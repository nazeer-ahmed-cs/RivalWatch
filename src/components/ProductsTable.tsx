import { ExternalLink, ImageOff } from 'lucide-react';
import { motion } from 'motion/react';
import type { PkrDisplayOptions, ProductItem } from '../types';
import {
  PKR_ESTIMATE_FOOTNOTE,
  formatCurrencyPrice,
  getDisplayUrl,
  safeHttpsUrl,
} from '../utils/format';
import { productImage } from '../utils/imagery';

interface ProductsTableProps {
  products: ProductItem[];
  competitorUrl?: string | null;
  pkrDisplay?: PkrDisplayOptions;
}

export function ProductsTable({ products, competitorUrl, pkrDisplay }: ProductsTableProps) {
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-12 text-center">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-stone-100 text-stone-400">
          <ImageOff className="h-5 w-5" />
        </span>
        <p className="mt-3 text-sm font-medium text-stone-700">No products extracted yet</p>
        <p className="mt-1 text-xs text-stone-500">
          Run a check to capture each storefront’s top product sample.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50/60 text-[12px] font-semibold text-stone-500">
              <th className="px-6 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Current Price</th>
              <th className="px-4 py-3 text-right">Original Price</th>
              <th className="px-6 py-3 text-right">Discount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-sm">
            {products.map((product, idx) => {
              const currentFormatted = formatCurrencyPrice(
                product.currentPrice,
                product.currency,
                pkrDisplay
              );
              const hasOriginal =
                product.originalPrice !== null && product.originalPrice !== undefined;
              const safeProductHref = getDisplayUrl(competitorUrl, product.productUrl);
              const fallbackThumb = productImage(product.name, product.category, 120, 150);
              const safeProductThumb = safeHttpsUrl(product.imageUrl) ?? fallbackThumb;

              return (
                <motion.tr
                  key={`${product.productUrl || product.name}-${idx}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: Math.min(idx * 0.03, 0.3) }}
                  className="group transition-colors hover:bg-stone-50/70"
                >
                  <td className="min-w-[240px] px-6 py-3">
                    <div className="flex items-center gap-3">
                      <span className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-stone-100 ring-1 ring-stone-200/70">
                        <img
                          src={safeProductThumb}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.src !== fallbackThumb) {
                              img.src = fallbackThumb;
                            }
                          }}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                      </span>
                      <div className="min-w-0">
                        {safeProductHref ? (
                          <a
                            href={safeProductHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-medium text-stone-900 hover:text-[#881337]"
                          >
                            <span className="line-clamp-2">{product.name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-stone-400" />
                          </a>
                        ) : (
                          <span className="font-medium text-stone-900">{product.name}</span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-block rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                      {product.category || 'Apparel'}
                    </span>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3 text-right">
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

                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs text-stone-500 tabular-nums">
                    {hasOriginal ? (
                      <span className="line-through">
                        {formatCurrencyPrice(product.originalPrice, product.currency, pkrDisplay)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>

                  <td className="whitespace-nowrap px-6 py-3 text-right">
                    {product.discountPercent !== null && product.discountPercent > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-gradient-to-r from-[#881337]/10 to-[#c6a15b]/15 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#881337] ring-1 ring-[#881337]/15">
                        {product.discountPercent}% OFF
                      </span>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 border-t border-stone-200 bg-stone-50/70 px-6 py-3 text-xs text-stone-500">
        <p>{PKR_ESTIMATE_FOOTNOTE}</p>
        <p>
          Sample note: Each scrape captures the top rendered products on the page (typically ~16
          items).
        </p>
      </div>
    </div>
  );
}
