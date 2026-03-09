import { ROUTE_BREADCRUMBS } from '@/constants/breadcrumbs';
import { useLocation, matchPath } from 'react-router-dom';

export const useBreadcrumbs = () => {
  const location = useLocation();

  const match = ROUTE_BREADCRUMBS.find((route) =>
    matchPath({ path: route.path, end: true }, location.pathname)
  );

  return match?.breadcrumbs || [];
};
