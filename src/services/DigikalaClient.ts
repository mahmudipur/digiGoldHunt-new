import axios from 'axios';
import { UserSession } from '../types/User';
import { UserFilter } from '../types/Filter';

export class DigikalaClient {
  async getGoldCategories(): Promise<{ title: string; url: { uri: string } }[]> {
    const res = await axios.get('https://api.digikala.com/v1/dynamic-landing/gold-jwelery-category-page/');
    const widgets = res.data.data.widgets;
    const target = widgets.find((w: any) => w.widget_type === 'images_row' && w.title.includes('دسته بندی'));
    return target?.data?.items || [];
  }

  async getProductsForFilter(filter: UserFilter): Promise<any[]> {
    if (filter.source === 'incredible') {
      return this.getIncredibleOffers(filter.categoryUri);
    } else {
      return this.getWidgetCategoryProducts(filter.categoryUri);
    }
  }

  async getIncredibleOffers(categoryUri: string): Promise<any[]> {
    const ids: number[] = [];
    const url = `https://api.digikala.com/v1/incredible-offers/products/?category_id=11382&page=1`;
    const firstRes = await axios.get(url);
    const { total_pages } = firstRes.data.data.pager;
    ids.push(...firstRes.data.data.products.map((p: any) => p.id));

    if (total_pages > 1) {
      const pages = Array.from({ length: total_pages - 1 }, (_, i) => i + 2);
      const promises = pages.map(page =>
        axios.get(url.replace('page=1', `page=${page}`))
      );
      const rest = await Promise.all(promises);
      rest.forEach(r => {
        ids.push(...r.data.data.products.map((p: any) => p.id));
      });
    }

    const productDetails = await Promise.all(ids.map(id => this.getProductDetails(id)));
    return productDetails.filter(Boolean);
  }

  async getWidgetCategoryProducts(categoryUri: string): Promise<any[]> {
    const url = `https://api.digikala.com/v1${categoryUri}`;
    const res = await axios.get(url);
    const ids = res.data.data.products.map((p: any) => p.id);
    const productDetails = await Promise.all(ids.map((id: number) => this.getProductDetails(id)));
    return productDetails.filter(Boolean);
  }

  async getProductDetails(productId: number): Promise<any | null> {
    try {
      const url = `https://api.digikala.com/v2/product/${productId}`;
      const res = await axios.get(url);
      return res.data.data;
    } catch {
      return null;
    }
  }

  extractValidVariants(product: any, user: UserSession, filter: UserFilter): any[] {
    const result: any[] = [];
    const maxProfit = filter.customProfit ?? user.maxProfit;

    for (const variant of product.variants || []) {
      const price = variant.price?.selling_price;
      const gold = variant.price?.gold_price_details;
      if (!price || !gold) continue;

      const unitCost = gold.size * gold.gold_price;
      const profit = ((price / unitCost) - 1) * 100;

      // Digipay logic
      let finalProfit = profit;
      if (filter.useDigiPay && user.credit < price) {
        const first = price - user.credit;
        const rest = ((price - first) * 1.04 * 3);
        finalProfit = ((first + rest) / unitCost - 1) * 100;
      }

      if (finalProfit <= maxProfit) {
        result.push({
          name: variant.title,
          price: variant.price,
          profit: finalProfit
        });
      }
    }

    return result;
  }
}