export class MessageBuilder {
  static formatVariants(product: any, variants: any[], lang: 'fa' | 'en' = 'en'): string {
    const title = product.title_fa;
    const link = `https://www.digikala.com${product.url.uri}`;
    const lines = [`<b><a href="${link}">${title}</a></b>`];

    variants.forEach((variant: any, i: number) => {
      lines.push(`\n<b>${i + 1}</b>. ${variant.name}`);
      lines.push(`💰 ${variant.price.selling_price.toLocaleString()} IRR`);
      lines.push(`📈 ${variant.profit.toFixed(2)}%`);
    });

    return lines.join('\n');
  }
}
