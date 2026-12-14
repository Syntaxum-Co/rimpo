import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { tabRootPath } from '../tabs';

/**
 * Back for pushed phone screens, the same as system back: pop to the entry below, or, on a
 * cold deep link with nothing of the app below, replace this screen with `fallback` (the root
 * of the screen's tab unless the screen has a parent of its own, such as a thread's room).
 */
export const usePhoneBack = (fallback?: string): (() => void) => {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    const first = location.key === 'default' || window.history.state?.idx === 0;
    if (first) {
      navigate(fallback ?? tabRootPath(location.pathname, location.state), { replace: true });
    } else navigate(-1);
  }, [navigate, location.key, location.pathname, location.state, fallback]);
};
