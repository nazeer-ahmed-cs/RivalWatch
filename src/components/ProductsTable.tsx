import { ExternalLink } from 'lucide-react';
import type { ProductItem } from '../types';
import { formatCurrencyPrice } from '../utils/format';

interface ProductsTableProps {
  products: ProductItem[];
}

export function ProductsTable({ products }: ProductsTableProps) {
  if (products.length === 0) {
    return (
      <div className="px-6 py-10 text-center text-sm text-stone-500">
        No products extracted yet.
      </div>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50/60 text-[12px] font-semibold text-stone-500">
              <th className="py-3 px-6">Product</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4 text-right">Current Price</th>
              <th className="py-3 px-4 text-right">Original Price</th>
              <th className="py-3 px-6 text-right">Discount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-sm">
            {products.map((product, idx) => {
              const currentFormatted = formatCurrencyPrice(
                product.currentPrice,
                product.currency
              );
              const hasOriginal =
                product.originalPrice !== null && product.originalPrice !== undefined;

              return (
                <tr
                  key={`${product.productUrl || product.name}-${idx}`}
                  className="hover:bg-stone-50/70 transition-colors"
                >
                  <td className="py-3 px-6 min-w-[210px]">
                    {product.productUrl ? (
                      <a
                        href={product.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-stone-900 hover:text-[#881337] inline-flex items-center gap-1.5"
                      >
                        <span>{product.name}</span>
                        <ExternalLink className="w-3 h-3 text-stone-400 shrink-0" />
                      </a>
                    ) : (
                      <span className="font-medium text-stone-900">{product.name}</span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-xs text-stone-600 whitespace-nowrap">
                    {product.category || 'Apparel'}
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <span
                      className={`font-mono tabular-nums ${
                        product.currentPrice !== null
                          ? 'text-sm font-semibold text-stone-900'
                          : 'text-xs font-medium text-stone-500'
                      }`}
                    >
                      {currentFormatted}
                    </span>
                  </td>

                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-stone-500 whitespace-nowrap">
                    {hasOriginal ? (
                      <span className="line-through">
                        {formatCurrencyPrice(product.originalPrice, product.currency)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>

                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    {product.discountPercent !== null && product.discountPercent > 0 ? (
                      <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold bg-[#881337]/10 text-[#881337] rounded tabular-nums">
                        {product.discountPercent}% OFF
                      </span>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="px-6 py-3 bg-stone-50/70 border-t border-stone-200 text-xs text-stone-500">
        Sample note: Each scrape captures the top rendered products on the page (typically ~16 items) in the storefront&apos;s displayed currency.
      </p>
    </div>
  );
}
