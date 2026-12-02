import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const APP_LINK_HOSTS = new Set([
  'projeto-gps-mytracklist.vercel.app',
]);

/**
 * Converte uma URL externa do MyTrackList (Android App Link) em rota interna do React Router.
 * Ex.: https://projeto-gps-mytracklist.vercel.app/r/42 -> /review/42
 */
function resolveInternalRoute(parsedUrl) {
  let pathname = parsedUrl.pathname || '/';
  if (/^\/r\/([^/]+)\/?$/.test(pathname)) {
    pathname = pathname.replace(/^\/r\//, '/review/');
  }
  return `${pathname}${parsedUrl.search || ''}`;
}

/**
 * Integração nativa para Android e iOS via Capacitor:
 * - Intercepta o botão Voltar físico/gesto do Android para voltar telas no Router
 *   em vez de fechar o app imediatamente.
 * - Recebe Deep Links (`mytracklist://auth-callback`, `mytracklist://spotify-callback`)
 *   e Android App Links (`https://projeto-gps-mytracklist.vercel.app/...`).
 * - Abre a rota correta ao tocar em uma notificação push nativa (FCM).
 */
export default function NativeAppBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshUser } = useAuth();

  useEffect(() => {
    let backHandle = null;

    import('@capacitor/core')
      .then(({ Capacitor }) => {
        if (!Capacitor.isNativePlatform()) return;

        import('@capacitor/app')
          .then(({ App }) => {
            App.addListener('backButton', ({ canGoBack }) => {
              if (location.pathname === '/' || location.pathname === '/login') {
                App.exitApp();
              } else if (canGoBack) {
                navigate(-1);
              } else {
                navigate('/');
              }
            }).then((handle) => {
              backHandle = handle;
            });
          })
          .catch(() => {});
      })
      .catch(() => {});

    return () => {
      if (backHandle) {
        backHandle.remove();
      }
    };
  }, [navigate, location.pathname]);

  useEffect(() => {
    let urlHandle = null;
    let pushActionHandle = null;

    import('@capacitor/core')
      .then(({ Capacitor }) => {
        if (!Capacitor.isNativePlatform()) return;

        import('@capacitor/app')
          .then(({ App }) => {
            App.addListener('appUrlOpen', async ({ url }) => {
              if (!url) return;

              // Fecha o Chrome Custom Tab assim que o deep link volta para o app
              import('@capacitor/browser')
                .then(({ Browser }) => Browser.close().catch(() => {}))
                .catch(() => {});

              try {
                const parsed = new URL(url);

                // Android App Links (HTTPS da Vercel)
                if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && APP_LINK_HOSTS.has(parsed.hostname)) {
                  navigate(resolveInternalRoute(parsed), { replace: false });
                  return;
                }

                // Custom Scheme (mytracklist://...)
                const host = parsed.hostname || parsed.pathname.replace(/^\/+/, '');
                if (host === 'auth-callback') {
                  const token = parsed.searchParams.get('token');
                  const isNewUser = parsed.searchParams.get('isNewUser') === '1';
                  if (token) {
                    localStorage.setItem('mtl_token', token);
                    await refreshUser();
                    navigate(isNewUser ? '/login?onboarding=1' : '/', { replace: true });
                  }
                } else if (host === 'spotify-callback') {
                  navigate(`/settings${parsed.search}`, { replace: true });
                }
              } catch (err) {
                console.error('Erro ao processar deep link:', err);
              }
            }).then((handle) => {
              urlHandle = handle;
            });
          })
          .catch(() => {});

        import('@capacitor/push-notifications')
          .then(({ PushNotifications }) => {
            PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
              const targetUrl = action?.notification?.data?.url;
              if (typeof targetUrl === 'string' && targetUrl.startsWith('/')) {
                navigate(targetUrl);
              }
            }).then((handle) => {
              pushActionHandle = handle;
            });
          })
          .catch(() => {});
      })
      .catch(() => {});

    return () => {
      if (urlHandle) urlHandle.remove();
      if (pushActionHandle) pushActionHandle.remove();
    };
  }, [navigate, refreshUser]);

  return null;
}
