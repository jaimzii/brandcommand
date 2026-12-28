import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { BrandProvider, useBrandContext } from '../components/BrandProvider'
import { CreatePostModalProvider } from '../components/composer/CreatePostModalContext'
import { detectBrandFromSubdomain } from '../lib/subdomain'

function ShellInner() {
  const { brandSlug } = useParams<{ brandSlug?: string }>()
  const location = useLocation()
  const { loading, brands, activeBrand } = useBrandContext()
  const subdomainBrand = detectBrandFromSubdomain()
  const onAdmin = location.pathname === '/admin'

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-950 text-neutral-400">
        Loading…
      </div>
    )
  }

  if (onAdmin) {
    return (
      <CreatePostModalProvider>
        <Outlet />
      </CreatePostModalProvider>
    )
  }

  if (brands.length === 0) {
    return <Navigate to="/admin" replace />
  }

  const brand = subdomainBrand
    ? brands.find((b) => b.slug === subdomainBrand) ?? brands[0]!
    : (brands.find((b) => b.slug === brandSlug) ?? brands[0]!)

  if (!brandSlug) {
    return <Navigate to={`/${brand.slug}/dashboard`} replace />
  }

  if (brandSlug === 'all') {
    return <Navigate to={`/${brand.slug}/dashboard`} replace />
  }

  if (!activeBrand) {
    return <Navigate to={`/${brand.slug}/dashboard`} replace />
  }

  return (
    <CreatePostModalProvider>
      <Outlet />
    </CreatePostModalProvider>
  )
}

export default function Shell() {
  return (
    <BrandProvider>
      <ShellInner />
    </BrandProvider>
  )
}
