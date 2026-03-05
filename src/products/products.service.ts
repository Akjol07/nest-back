import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class ProductsService {
  private readonly CACHE_TTL = 300;

  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly redisService: RedisService,
  ) {}

  async create(dto: CreateProductDto): Promise<Product> {
    const product = this.productRepo.create(dto);
    const saved = await this.productRepo.save(product);
    await this.clearListCache();
    return saved;
  }

  async findAll(): Promise<Product[]> {
    const cacheKey = 'products:all';

    const cached = await this.redisService.get<Product[]>(cacheKey);
    if (cached) {
      console.log('products из кеша Redis');
      return cached;
    }

    const products = await this.productRepo.find({
      where: { isActive: true },
      order: { createdAt: 'DESC' },
    });

    await this.redisService.set(cacheKey, products, this.CACHE_TTL);
    console.log('products сохранены в Redis');
    return products;
  }

  async findById(id: number): Promise<Product> {
    const cacheKey = `products:${id}`;

    const cached = await this.redisService.get<Product>(cacheKey);
    if (cached) return cached;

    const product = await this.productRepo.findOne({ where: { id } });
    if (!product) throw new NotFoundException(`Продукт #${id} не найден`);

    await this.redisService.set(cacheKey, product, this.CACHE_TTL);
    return product;
  }

  async update(id: number, dto: CreateProductDto): Promise<Product> {
    const product = await this.productRepo.findOne({ where: { id } });
    if (!product) throw new NotFoundException(`Продукт #${id} не найден`);

    Object.assign(product, dto);
    const saved = await this.productRepo.save(product);

    await this.redisService.del(`products:${id}`);
    await this.clearListCache();
    return saved;
  }

  async remove(id: number): Promise<{ message: string }> {
    const product = await this.productRepo.findOne({ where: { id } });
    if (!product) throw new NotFoundException(`Продукт #${id} не найден`);

    await this.productRepo.remove(product);
    await this.redisService.del(`products:${id}`);
    await this.clearListCache();
    return { message: `Продукт #${id} удалён` };
  }

  private async clearListCache(): Promise<void> {
    await this.redisService.del('products:all');
  }
}
