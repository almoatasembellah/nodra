import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import StoreLayout from './components/layout/StoreLayout'
import { GuestOnly, RequireAuth, RequirePermission } from './components/routing/Guards'
import { NotFound } from './pages/Simple'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/auth/AuthPages'
import Account from './pages/account/Account'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import OrderPage from './pages/OrderPage'
import ContentPage from './pages/ContentPage'
import Looks from './pages/Looks'

// Admin code is a separate chunk: shoppers never download it
const AdminLayout = lazy(() => import('./admin/AdminLayout'))
const Overview = lazy(() => import('./admin/pages/Overview'))
const Staff = lazy(() => import('./admin/pages/Staff'))
const Roles = lazy(() => import('./admin/pages/Roles'))
const Products = lazy(() => import('./admin/pages/Products'))
const ProductEdit = lazy(() => import('./admin/pages/ProductEdit'))
const Categories = lazy(() => import('./admin/pages/Categories'))
const Options = lazy(() => import('./admin/pages/Options'))
const Orders = lazy(() => import('./admin/pages/Orders'))
const OrderDetail = lazy(() => import('./admin/pages/OrderDetail'))
const Shipping = lazy(() => import('./admin/pages/Shipping'))
const Coupons = lazy(() => import('./admin/pages/Coupons'))
const Customers = lazy(() => import('./admin/pages/Customers'))
const Settings = lazy(() => import('./admin/pages/Settings'))
const AdminReviews = lazy(() => import('./admin/pages/Reviews'))
const PagesList = lazy(() => import('./admin/pages/Pages').then((m) => ({ default: m.PagesList })))
const PageEdit = lazy(() => import('./admin/pages/Pages').then((m) => ({ default: m.PageEdit })))
const HomeBuilder = lazy(() => import('./admin/pages/HomeBuilder'))
const LooksList = lazy(() => import('./admin/pages/Looks').then((m) => ({ default: m.LooksList })))
const LookEdit = lazy(() => import('./admin/pages/Looks').then((m) => ({ default: m.LookEdit })))
const PRODUCTS = ['products.view', 'products.manage']
const ORDERS = ['orders.view', 'orders.manage']

export default function App() {
  return (
    <Suspense fallback={<div className="container py-5 text-center text-muted-clay" role="status">…</div>}>
    <Routes>
      <Route element={<StoreLayout />}>
        {/* The store is the Looks runway only: it is the home page, and the old catalog URLs land on it */}
        <Route index element={<Looks />} />
        {['looks', 'shop', 'shop/:category', 'product/:slug', 'wishlist', 'new'].map((p) => (
          <Route key={p} path={p} element={<Navigate to="/" replace />} />
        ))}
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order/:number" element={<OrderPage />} />
        <Route path="page/:slug" element={<ContentPage />} />
        <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
        <Route path="forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="account" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="admin" element={<RequirePermission perm="dashboard.view"><AdminLayout /></RequirePermission>}>
        <Route index element={<Overview />} />
        <Route path="staff" element={<RequirePermission perm="users.manage"><Staff /></RequirePermission>} />
        <Route path="roles" element={<RequirePermission perm="users.manage"><Roles /></RequirePermission>} />
        <Route path="products" element={<RequirePermission perm={PRODUCTS}><Products /></RequirePermission>} />
        <Route path="products/:id" element={<RequirePermission perm={PRODUCTS}><ProductEdit /></RequirePermission>} />
        <Route path="categories" element={<RequirePermission perm={['categories.manage', ...PRODUCTS]}><Categories /></RequirePermission>} />
        <Route path="options" element={<RequirePermission perm={PRODUCTS}><Options /></RequirePermission>} />
        <Route path="orders" element={<RequirePermission perm={ORDERS}><Orders /></RequirePermission>} />
        <Route path="orders/:id" element={<RequirePermission perm={ORDERS}><OrderDetail /></RequirePermission>} />
        <Route path="customers" element={<RequirePermission perm="customers.view"><Customers /></RequirePermission>} />
        <Route path="shipping" element={<RequirePermission perm="shipping.manage"><Shipping /></RequirePermission>} />
        <Route path="coupons" element={<RequirePermission perm="coupons.manage"><Coupons /></RequirePermission>} />
        <Route path="settings" element={<RequirePermission perm="settings.manage"><Settings /></RequirePermission>} />
        <Route path="reviews" element={<RequirePermission perm="reviews.manage"><AdminReviews /></RequirePermission>} />
        <Route path="pages" element={<RequirePermission perm="content.manage"><PagesList /></RequirePermission>} />
        <Route path="pages/:id" element={<RequirePermission perm="content.manage"><PageEdit /></RequirePermission>} />
        <Route path="home" element={<RequirePermission perm="content.manage"><HomeBuilder /></RequirePermission>} />
        <Route path="looks" element={<RequirePermission perm="looks.manage"><LooksList /></RequirePermission>} />
        <Route path="looks/:id" element={<RequirePermission perm="looks.manage"><LookEdit /></RequirePermission>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </Suspense>
  )
}
