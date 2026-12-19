import React from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CustomerMenuPage } from './pages/CustomerMenuPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ManagerDashboardPage } from './pages/ManagerDashboardPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { PrintableQrSheetPage } from './pages/PrintableQrSheetPage';
import { StaffBoardPage } from './pages/StaffBoardPage';

export const App: React.FC = () => (
  <MotionConfig reducedMotion="user">
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/t/:token" element={<CustomerMenuPage />} />
        <Route path="/t/:token/orders/:orderNo" element={<OrderTrackingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/staff" element={<StaffBoardPage />} />
        <Route path="/admin" element={<ManagerDashboardPage />} />
        <Route path="/admin/qr-sheet" element={<PrintableQrSheetPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </MotionConfig>
);

export default App;
