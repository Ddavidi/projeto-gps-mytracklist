import React, { useState, lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import HomePage from './pages/HomePage';
import Navbar from './components/Navbar';
import MobileBottomNav from './components/MobileBottomNav';
import NativeAppBridge from './components/NativeAppBridge';
import OfflineBanner from './components/OfflineBanner';
import ErrorBoundary from './components/ErrorBoundary';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import GlobalPlayer from './components/GlobalPlayer';
import { BOTTOM_NAV_HEIGHT, PLAYER_HEIGHT, PLAYER_MOBILE_GAP, isBottomNavHidden } from './utils/layout';

// Code splitting por rota: reduz o bundle inicial no 4G e no APK.
const LoginPage = lazy(() => import('./pages/LoginPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const MobileAuthBridgePage = lazy(() => import('./pages/MobileAuthBridgePage'));
const SearchResultsPage = lazy(() => import('./pages/SearchResultsPage'));
const TrackDetailsPage = lazy(() => import('./pages/TrackDetailsPage'));
const AlbumDetailsPage = lazy(() => import('./pages/AlbumDetailsPage'));
const ArtistDetailsPage = lazy(() => import('./pages/ArtistDetailsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const PublicProfilePage = lazy(() => import('./pages/PublicProfilePage'));
const UserSearchPage = lazy(() => import('./pages/UserSearchPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ExplorePage = lazy(() => import('./pages/ExplorePage'));
const ListDetailsPage = lazy(() => import('./pages/ListDetailsPage'));
const PublicReviewPage = lazy(() => import('./pages/PublicReviewPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const ClubsPage = lazy(() => import('./pages/ClubsPage'));
const ClubDetailsPage = lazy(() => import('./pages/ClubDetailsPage'));
const ClubJoinPage = lazy(() => import('./pages/ClubJoinPage'));

function RouteLoader() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '45vh' }}>
      <CircularProgress color="primary" size={32} />
    </Box>
  );
}

/**
 * Espaço reservado no fim da página para que a navegação inferior e o player
 * nunca cubram o conteúdo. Só reserva espaço do player quando ele está aberto.
 */
function useMainBottomPadding() {
  const { isVisible } = usePlayer();
  const { pathname } = useLocation();
  const navSpace = isBottomNavHidden(pathname) ? 0 : BOTTOM_NAV_HEIGHT;
  const playerSpaceMobile = isVisible ? PLAYER_HEIGHT + PLAYER_MOBILE_GAP : 0;
  return {
    xs: `calc(${navSpace + playerSpaceMobile + 24}px + env(safe-area-inset-bottom))`,
    md: `${(isVisible ? PLAYER_HEIGHT : 0) + 28}px`,
  };
}

function MainContent({ children }) {
  const pb = useMainBottomPadding();
  return (
    <Box component="main" sx={{ flex: 1, pb }}>
      {children}
    </Box>
  );
}

function App() {
  const { loading } = useAuth();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', bgcolor: 'background.default' }}>
        <CircularProgress color="primary" />
      </Box>
    );
  }

  return (
    <ErrorBoundary>
    <PlayerProvider>
      <NativeAppBridge />
      <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
        <OfflineBanner />
        <Navbar
          externalSearchOpen={mobileSearchOpen}
          onExternalSearchClose={() => setMobileSearchOpen(false)}
        />
        <MainContent>
          <Suspense fallback={<RouteLoader />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/lists/:id" element={<ListDetailsPage />} />
              <Route path="/review/:id" element={<PublicReviewPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<LoginPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/mobile-auth" element={<MobileAuthBridgePage />} />
              <Route path="/search" element={<SearchResultsPage />} />
              <Route path="/track/:id" element={<ProtectedRoute><TrackDetailsPage /></ProtectedRoute>} />
              <Route path="/music/:id" element={<ProtectedRoute><TrackDetailsPage /></ProtectedRoute>} />
              <Route path="/album/:id" element={<ProtectedRoute><AlbumDetailsPage /></ProtectedRoute>} />
              <Route path="/artist/:id" element={<ProtectedRoute><ArtistDetailsPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/user/:username" element={<ProtectedRoute><PublicProfilePage /></ProtectedRoute>} />
              <Route path="/search-users" element={<ProtectedRoute><UserSearchPage /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/clubs" element={<ProtectedRoute><ClubsPage /></ProtectedRoute>} />
              <Route path="/clubs/join/:code" element={<ProtectedRoute><ClubJoinPage /></ProtectedRoute>} />
              <Route path="/clubs/:id" element={<ProtectedRoute><ClubDetailsPage /></ProtectedRoute>} />
            </Routes>
          </Suspense>
        </MainContent>
        <GlobalPlayer />
        <MobileBottomNav onOpenSearch={() => setMobileSearchOpen(true)} />
      </Box>
    </PlayerProvider>
    </ErrorBoundary>
  );
}

export default App;
