import { useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import useNarrow from "../announcements/useNarrow";

// Which one of the list is open. It is in the address, so the Back button works on
// a phone, where the list and the open one each fill the screen.
function useOpenItem(name) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const isNarrow = useNarrow();

  const open = (id) => {
    navigate(
      { search: `?${name}=${id}` },
      { replace: !isNarrow, state: isNarrow ? { fromList: true } : undefined },
    );
    if (isNarrow) window.scrollTo(0, 0);
  };

  // To the one before or after it, without another step for the Back button
  const swap = (id) => navigate({ search: `?${name}=${id}` }, { replace: true, state });

  const close = useCallback(() => {
    if (state?.fromList) navigate(-1);
    else navigate({ search: "" }, { replace: true });
  }, [state, navigate]);

  return { openId: params.get(name), open, swap, close, isNarrow };
}

export default useOpenItem;
