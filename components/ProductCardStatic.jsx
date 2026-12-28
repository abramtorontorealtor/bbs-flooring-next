import ProductCardBody from './ProductCardBody';
import { tradeFields } from '@/lib/trade/shown-price';

// Static cards never receive a heart, click handlers or a signed-in user's data.
export default function ProductCardStatic({ product, priority = false, veneerChip, clickChip }) {
  return (
    <ProductCardBody product={product} priority={priority} veneerChip={veneerChip} clickChip={clickChip}
      tradeProduct={tradeFields(product)} />
  );
}
