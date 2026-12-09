import { Link } from 'react-router-dom';
import { useWishlist } from '../../hooks/useWishlist';
import { ProductGrid } from '../../components/product/ProductGrid';
import { AccountPage } from './AccountLayout';

export function WishlistPage() {
  const { data, isLoading } = useWishlist();

  return (
    <AccountPage title="Wishlist" description="Pieces you saved.">
      {!isLoading && !data?.items?.length ? (
        <div className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-6 py-12 text-center shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <p className="text-lg font-semibold">Nothing saved yet</p>
          <p className="mt-2 text-sm text-[var(--color-text-muted)]">Save a piece from its product page and it will stay here.</p>
          <Link to="/shop" className="shop-continue mt-6 inline-flex min-h-11 items-center border px-4 text-sm">
            Continue shopping
          </Link>
        </div>
      ) : (
        <ProductGrid products={data?.items} loading={isLoading} />
      )}
    </AccountPage>
  );
}
