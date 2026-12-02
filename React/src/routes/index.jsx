import { createBrowserRouter } from 'react-router';
import { lazy } from 'react';
import { defaultRoutes, generateRoutes } from './routes';
import RouteWrapper from './route';
import { LazyWrapper } from '@components/UI';

const AuthorizedLayout = lazy(() => import('@pages/Layouts/Authorized'));
const SignIn = lazy(() => import('@pages/SignIn'));
const NotFound = lazy(() => import('@pages/Layouts/Authorized/notFound'));

const router = createBrowserRouter([
  {
    path: '/signIn',
    element: (
      <LazyWrapper>
        <SignIn />
      </LazyWrapper>
    ),
  },
  {
    path: '/',
    element: (
      <LazyWrapper>
        <AuthorizedLayout />
      </LazyWrapper>
    ),
    children: [
      ...generateRoutes(defaultRoutes, RouteWrapper),
      {
        path: '*',
        element: <RouteWrapper element={NotFound} />,
      },
    ],
  },
]);

export default router;
