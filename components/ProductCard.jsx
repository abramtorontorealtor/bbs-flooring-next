'use client';

import React from 'react';
import ProductCardBody from './ProductCardBody';
import SaveButton from './SaveButton';
import { useAuth } from '@/lib/auth-context';
import { trackPdpTap } from '@/lib/pdp-contact';
import { Analytics } from '@/components/analytics';
import { veneerChip as veneerChipFor, veneerEventValue } from '@/lib/veneer';

const ProductCard = React.forwardRef(({ product, isSaved, user: userProp, index, listName, veneerChip, veneerEvent, clickChip }, ref) => {
  // undefined = work it out from the product, null = show none, string = show that text
  const chip = veneerChip === undefined ? veneerChipFor(product) : veneerChip;
  const { user: authUser } = useAuth();
  const user = userProp !== undefined ? userProp : authUser;

  const handleClick = () => {
    sessionStorage.setItem('products_scroll', window.scrollY.toString());
    sessionStorage.setItem('product_referrer', window.location.pathname + window.location.search);
    // veneer_chip: '3plus' | 'option' | 'mixed' | 'none' (a collection card passes its own value)
    if (listName) Analytics.trackSelectItem(product, index, listName, { veneer_chip: veneerEvent ?? veneerEventValue(chip, null) });
  };

  const contact = channel => e => {
    e.stopPropagation();
    trackPdpTap(channel, 'product_card', product);
  };

  return (
    <ProductCardBody
      cardRef={ref} product={product} tradeProduct={product} veneerChip={chip} clickChip={clickChip}
      onSelect={handleClick} onCall={contact('call')} onText={contact('text')} onWhatsApp={contact('whatsapp')}
      save={<SaveButton product={product} user={user} isSaved={isSaved}
        className="absolute bottom-1 right-1 h-tap w-tap justify-center rounded-button bg-page shadow-control hover:bg-band [&:not(:has(svg[fill=currentColor]))]:!text-ink" />}
    />
  );
});

ProductCard.displayName = 'ProductCard';
export default ProductCard;
