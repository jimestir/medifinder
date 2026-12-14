import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import HomePage from './pages/HomePage'
import PharmaciesPage from './pages/PharmaciesPage'
import CartPage from './pages/CartPage'
import ReservationsPage from './pages/ReservationsPage'
import InventoryPage from './pages/InventoryPage'
import LivePage from './pages/LivePage'
import AdminPharmaciesPage from './pages/AdminPharmaciesPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import RegisterPharmacyPage from './pages/RegisterPharmacyPage'

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="/pharmacies" element={<PharmaciesPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/register/pharmacy" element={<RegisterPharmacyPage />} />
              <Route element={<ProtectedRoute roles={['CLIENT']} />}>
                <Route path="/cart" element={<CartPage />} />
              </Route>
              <Route element={<ProtectedRoute />}>
                <Route path="/reservations" element={<ReservationsPage />} />
              </Route>
              <Route element={<ProtectedRoute roles={['PHARMACY']} />}>
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/live" element={<LivePage />} />
              </Route>
              <Route element={<ProtectedRoute roles={['ADMIN']} />}>
                <Route path="/admin/pharmacies" element={<AdminPharmaciesPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  )
}
