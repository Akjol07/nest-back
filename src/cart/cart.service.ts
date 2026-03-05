import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { ProductsService } from '../products/products.service';
import { AddToCartDto, UpdateCartDto } from './dto/create-cart.dto';

export interface CartItem {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

@Injectable()
export class CartService {
  private readonly CART_TTL = 86400 * 7;

  constructor(
    private readonly redisService: RedisService,
    private readonly productsService: ProductsService,
  ) {}

  private cartKey(userId: number): string {
    return `cart:${userId}`;
  }

  async getCart(userId: number) {
    const data = await this.redisService.get<Record<string, CartItem>>(
      this.cartKey(userId),
    );
    const items = data ? Object.values(data) : [];
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    return { items, total, itemCount: items.length };
  }

  async addItem(userId: number, dto: AddToCartDto) {
    const product = await this.productsService.findById(dto.productId);

    if (product.stock < dto.quantity) {
      throw new BadRequestException(
        `Недостаточно товара. Доступно: ${product.stock}`,
      );
    }

    const cartData =
      (await this.redisService.get<Record<string, CartItem>>(
        this.cartKey(userId),
      )) || {};

    const key = String(dto.productId);
    const existingQty = cartData[key]?.quantity || 0;
    const newQty = existingQty + dto.quantity;

    cartData[key] = {
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      quantity: newQty,
      subtotal: Number(product.price) * newQty,
    };

    await this.redisService.set(this.cartKey(userId), cartData, this.CART_TTL);
    return this.getCart(userId);
  }

  async updateItem(userId: number, productId: number, dto: UpdateCartDto) {
    const cartData =
      (await this.redisService.get<Record<string, CartItem>>(
        this.cartKey(userId),
      )) || {};

    const key = String(productId);
    if (!cartData[key])
      throw new NotFoundException('Товар не найден в корзине');

    if (dto.quantity === 0) {
      delete cartData[key];
    } else {
      const product = await this.productsService.findById(productId);
      cartData[key].quantity = dto.quantity;
      cartData[key].subtotal = Number(product.price) * dto.quantity;
    }

    await this.redisService.set(this.cartKey(userId), cartData, this.CART_TTL);
    return this.getCart(userId);
  }

  async removeItem(userId: number, productId: number) {
    const cartData =
      (await this.redisService.get<Record<string, CartItem>>(
        this.cartKey(userId),
      )) || {};

    const key = String(productId);
    if (!cartData[key])
      throw new NotFoundException('Товар не найден в корзине');

    delete cartData[key];
    await this.redisService.set(this.cartKey(userId), cartData, this.CART_TTL);
    return this.getCart(userId);
  }

  async clearCart(userId: number): Promise<void> {
    await this.redisService.del(this.cartKey(userId));
  }
}
