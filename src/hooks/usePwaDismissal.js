import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  fetchPwaDismissalState,
  dismissPwaTemporarily,
  dismissPwaPermanently,
  clearPwaDismissal,
} from '@/redux/slices/pwaSlice';

export function usePwaDismissal() {
  const dispatch = useDispatch();
  const { dismissedAt, permanentlyDismissed, isLoading, isError } = useSelector((state) => state.pwa);

  useEffect(() => {
    // Only fetch if it's the initial load state (isLoading is true by default in slice)
    dispatch(fetchPwaDismissalState());
  }, [dispatch]);

  return {
    dismissedAt,
    permanentlyDismissed,
    isLoading,
    isError,
    dismissTemporarily: () => dispatch(dismissPwaTemporarily()),
    dismissPermanently: () => dispatch(dismissPwaPermanently()),
    clearDismissal: () => dispatch(clearPwaDismissal()),
  };
}
