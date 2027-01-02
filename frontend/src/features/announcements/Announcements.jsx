import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Paperclip, Pencil, Pin, SquarePen, Trash2 } from "lucide-react";
import { useLocation, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import SearchField from "../../components/SearchField";
import Toast from "../../components/Toast";
import { formatDate } from "../../utils/format";
import { retryPause } from "../../utils/retry";
import AnnouncementSheet from "./AnnouncementSheet";
import {
  formatSent,
  goneText,
  lineOf,
  problemOf,
  senderOf,
  toWhom,
  untilOf,
} from "./announcement";
import useNarrow from "./useNarrow";
import useOlderMatches from "./useOlderMatches";
import "./Announcements.css";

const EVERY = 60 * 1000;

const order = (a, b) =>
  b.is_pinned - a.is_pinned || new Date(b.sent_at) - new Date(a.sent_at) || b.id - a.id;

function Title({ item }) {
  const { t } = useTranslation();
  return (
    <span className="an-title">
      <span>{item.title}</span>
      {item.is_pinned && <Pin size={16} strokeWidth={1.8} role="img" aria-label={t("announcements.pinned")} />}
    </span>
  );
}

function Row({ item, isAdmin, isOpen, isFresh, onOpen }) {
  const { t } = useTranslation();
  const office = () =>
    [
      t("announcements.to", { who: toWhom(item) }),
      formatSent(item.sent_at),
      !item.from_office && t("announcements.by", { name: senderOf(item) }),
    ]
      .filter(Boolean)
      .join(" · ");
  const readers = () =>
    [
      t("announcements.readBy", { read: item.read, of: item.of }),
      item.has_ended &&
        t("announcements.endedLater", { date: formatDate(item.until, "short") }),
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <button
      type="button"
      className={`an-row ${item.is_new ? "is-new" : ""} ${isFresh ? "is-fresh" : ""}`}
      aria-current={isOpen || undefined}
      onClick={onOpen}
    >
      <Title item={item} />
      <span className="an-line">
        {isAdmin ? office() : item.text}
      </span>
      <span className="an-line is-small">
        {isAdmin ? readers() : lineOf(item)}
      </span>
    </button>
  );
}

function IconButton({ icon: Icon, label, isDanger = false, isFilled = false, onClick }) {
  return (
    <button
      type="button"
      className={`ui-icon-button ${isDanger ? "is-danger" : ""}`}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon
        size={21}
        strokeWidth={1.7}
        fill={isFilled ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}

// The whole announcement, with the buttons for who may change it
function Reader({ item, isAdmin, onBack, onFile, onEdit, onPin, onDelete }) {
  const { t } = useTranslation();
  const from =
    item.can_manage && (isAdmin || item.is_mine)
      ? t("announcements.fromTo", { from: senderOf(item), who: toWhom(item) })
      : senderOf(item);
  const sent = formatSent(item.sent_at);
  const headingRef = useRef(null);

  // On a phone the list is gone now, so the focus comes along
  useEffect(() => {
    if (onBack) headingRef.current.focus({ preventScroll: true });
  }, [onBack, item.id]);

  return (
    <article className="an-reader">
      <header className="an-head">
        {onBack && (
          <button type="button" className="ui-link an-back" onClick={onBack}>
            <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
            {t("announcements.allShort")}
          </button>
        )}
        {item.can_manage && (
          <div className="an-actions">
            <IconButton icon={Pencil} label={t("common.edit")} onClick={onEdit} />
            {!item.has_ended && (
              <IconButton
                icon={Pin}
                label={t(item.is_pinned ? "announcements.unpin" : "announcements.pin")}
                isFilled={item.is_pinned}
                onClick={onPin}
              />
            )}
            <IconButton icon={Trash2} label={t("common.delete")} isDanger onClick={onDelete} />
          </div>
        )}
      </header>
      {/* The key makes another one start at the top again */}
      <div className="an-scroll" key={item.id}>
        <div className="an-body-text">
          <h2 ref={headingRef} tabIndex={-1}>
            {item.title}
          </h2>
          <p className="an-from">
            {from} · {sent[0].toUpperCase() + sent.slice(1)}
            {item.is_edited && `, ${t("announcements.edited")}`}
          </p>
          <p className="an-text">{item.text}</p>
          {item.file && (
            <button type="button" className="an-file" onClick={onFile}>
              <Paperclip size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{item.file}</span>
            </button>
          )}
          {item.can_manage && (
            <div className="an-seen">
              <span>
                {t("announcements.readBy", { read: item.read, of: item.of })}
              </span>
              <span className="an-bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${item.of ? item.read / item.of : 0})` }} />
              </span>
              <span>{untilOf(item)}</span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Empty() {
  const { t } = useTranslation();
  return (
    <div className="an-none">
      {/* The megaphone from the drawing, in thin lines */}
      <svg
        width="72"
        height="72"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 9.5v5h3.5L17 19V5L7.5 9.5zM7.5 14.5V20h3v-4M20 10v4" />
      </svg>
      <h2>{t("announcements.none")}</h2>
    </div>
  );
}

function Skeleton({ isNarrow, showsList }) {
  const { t } = useTranslation();
  return (
    <div className="ui-panes an-page" role="status" aria-label={t("announcements.loading")}>
      {showsList && (
        <div className="an-list">
          <div className="an-head">
            <span className="ui-bone" style={{ width: 150, height: 22 }} />
          </div>
          <div className="an-scroll">
            <span className="ui-bone" style={{ height: 40, marginBottom: 10 }} />
            {[72, 54, 64, 48].map((width) => (
              <div className="an-row-bones" key={width}>
                <span className="ui-bone" style={{ width: `${width}%` }} />
                <span className="ui-bone" />
                <span className="ui-bone" style={{ width: "40%" }} />
              </div>
            ))}
          </div>
        </div>
      )}
      {(!isNarrow || !showsList) && (
        <div className="an-reader">
          <div className="an-head" />
          <div className="an-scroll">
            <div className="an-body-text">
              <span className="ui-bone" style={{ width: "62%", height: 30 }} />
              <span className="ui-bone" style={{ width: 190, height: 14, margin: "14px 0 32px" }} />
              {[94, 88, 46].map((width) => (
                <span
                  className="ui-bone"
                  key={width}
                  style={{ width: `${width}%`, height: 15, marginBottom: 14 }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Announcements() {
  const { t } = useTranslation();
  const { user, arrival, refreshUnread } = useOutletContext();
  const { announcementId: idInAddress } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isNarrow = useNarrow();
  const isAdmin = user?.role === "ADMIN";

  const [items, setItems] = useState(null);
  const [more, setMore] = useState(false);
  const [listed, setListed] = useState(0); // how far down the list it has loaded
  const [search, setSearch] = useState("");
  const [removed, setRemoved] = useState([]); // ids deleted here
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0); // goes up to try again
  const [ownClasses, setOwnClasses] = useState([]);
  // Open on a wide screen until someone chooses another. It stays the same one
  // when a new announcement comes in above it.
  const [firstId, setFirstId] = useState(null);
  const [newestAtFirst, setNewestAtFirst] = useState(0); // later ones slide in
  const [missing, setMissing] = useState(null); // an id in the address that is gone
  const [editing, setEditing] = useState(null); // an announcement, "new" or null
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  // Read on this page. An answer from just before that would still say "new".
  const seen = useRef(new Set());

  const clean = useCallback(
    (item) => (seen.current.has(item.id) ? { ...item, is_new: false } : item),
    [],
  );

  useEffect(() => {
    let isCurrent = true;
    Promise.all([api.get("/announcements/"), retryPause(asked)])
      .then(([{ data }]) => {
        if (!isCurrent) return;
        setItems(data.items);
        setListed(data.items.length);
        setMore(data.more);
        setNewestAtFirst(Math.max(0, ...data.items.map(({ id }) => id)));
        setFirstId(data.items[0]?.id ?? null);
        refreshUnread(); // some may have been read on another device
      })
      .catch(() => isCurrent && setFailed(true));
    return () => {
      isCurrent = false;
    };
  }, [asked, refreshUnread]);

  useEffect(() => {
    if (user?.role !== "TEACHER") return undefined;
    let isCurrent = true;
    api
      .get("/announcements/recipients/")
      .then(({ data }) => isCurrent && setOwnClasses(data.classes))
      .catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, [user?.role]);

  // Brings in what is new, and how many have read each one
  const isLoaded = items !== null;
  const update = useCallback(
    () =>
      api
        .get("/announcements/")
        .then(({ data }) =>
          setItems((current) => {
            const incoming = new Set(data.items.map(({ id }) => id));
            // The ones from "Show older" stay
            const oldest = data.more && data.items[data.items.length - 1];
            const older = oldest
              ? current.filter(
                  (item) =>
                    !incoming.has(item.id) && !item.is_pinned && order(oldest, item) < 0,
                )
              : [];
            return [...data.items.map(clean), ...older];
          }),
        )
        // No connection right now. It tries again in a minute.
        .catch(() => {}),
    [clean],
  );

  useEffect(() => {
    if (!isLoaded) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") update();
    }, EVERY);
    return () => clearInterval(timer);
  }, [isLoaded, update]);

  const arrivedId = arrival?.id;
  useEffect(() => {
    if (arrivedId && isLoaded) update();
  }, [arrivedId, isLoaded, update]);

  // Without it the page shows the list, and the first one beside it
  const announcementId = idInAddress === missing ? undefined : idInAddress;
  const wantedId = announcementId ? Number(announcementId) : isNarrow ? null : firstId;
  const open =
    items?.find(({ id }) => id === wantedId) ??
    // If the page was empty at first, the one that came first stays open
    (announcementId || isNarrow ? undefined : items?.at(firstId === null ? -1 : 0));

  // From a link to one further down the list, or someone deleted it just now
  const mustFetch = isLoaded && Boolean(announcementId) && !open;
  useEffect(() => {
    if (!mustFetch) return undefined;
    let isCurrent = true;
    api
      .get(`/announcements/${encodeURIComponent(announcementId)}/`)
      .then(({ data }) => {
        if (!isCurrent) return;
        setItems((current) =>
          current.some(({ id }) => id === data.id)
            ? current
            : [...current, data].sort(order),
        );
      })
      .catch((error) => {
        if (!isCurrent) return;
        setMissing(announcementId);
        setToast(problemOf(error));
        navigate("/announcements", { replace: true });
      });
    return () => {
      isCurrent = false;
    };
  }, [mustFetch, announcementId, navigate]);

  const change = (item) =>
    setItems((current) =>
      current.map((one) => (one.id === item.id ? clean(item) : one)).sort(order),
    );

  const openId = open?.id;
  const openIsNew = Boolean(open?.is_new);
  useEffect(() => {
    if (!openIsNew) return;
    api
      .post(`/announcements/${openId}/read/`)
      .then(() => {
        seen.current.add(openId);
        setItems((current) => current.map(clean));
        refreshUnread();
      })
      .catch(() => {});
  }, [openId, openIsNew, clean, refreshUnread]);

  const query = search.trim().toLowerCase();
  const { matches, isSearching, searchFailed } = useOlderMatches(query, more);
  const isMatch = (item) =>
    `${item.title}\n${item.text}\n${item.sender}`.toLowerCase().includes(query);
  const rows = !query
    ? items
    : [
        ...items.filter(isMatch),
        ...matches.filter(
          ({ id }) => !removed.includes(id) && !items.some((item) => item.id === id),
        ),
      ].sort(order);

  const choose = (item) => {
    // One that the search found further down
    if (!items.includes(item)) setItems([...items, item].sort(order));
    go(item.id);
  };

  const canSend = isAdmin || ownClasses.length > 0;

  const go = (id) => {
    setMissing(null);
    navigate(`/announcements/${id}`, {
      // On a phone the back button goes to the list
      replace: !isNarrow,
      state: isNarrow ? { fromList: true } : undefined,
    });
  };

  const back = useCallback(() => {
    if (location.state?.fromList) navigate(-1);
    else navigate("/announcements", { replace: true });
  }, [location.state, navigate]);

  const showOlder = async () => {
    setBusy(true);
    try {
      // A few again, in case some above them were deleted meanwhile
      const skip = Math.max(0, listed - 10);
      const { data } = await api.get("/announcements/", { params: { skip } });
      setItems((current) => {
        const known = new Set(current.map(({ id }) => id));
        return [...current, ...data.items.filter(({ id }) => !known.has(id))].sort(order);
      });
      setListed(skip + data.items.length);
      setMore(data.more);
    } catch (error) {
      setToast(problemOf(error));
    }
    setBusy(false);
  };

  const openFile = async () => {
    // Opened by the press itself. A window that opens later gets blocked.
    const tab = window.open("", "_blank");
    try {
      const { data } = await api.get(`/announcements/${open.id}/file/`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(data);
      if (tab) tab.location = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
    } catch {
      tab?.close();
      setToast(t("announcements.fileFailed"));
    }
  };

  const pin = async () => {
    const pinned = !open.is_pinned;
    try {
      await api.post(`/announcements/${open.id}/pin/`, { pinned });
      setToast(t(pinned ? "announcements.didPin" : "announcements.didUnpin"));
      update(); // another one may have lost its pin
    } catch (error) {
      setToast(problemOf(error));
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/announcements/${open.id}/`);
    } catch (error) {
      if (error.response?.status !== 404) {
        setToast(problemOf(error));
        setBusy(false);
        setDeleting(false);
        return;
      }
    }
    const rest = items.filter(({ id }) => id !== open.id);
    setItems(rest);
    setRemoved([...removed, open.id]);
    setFirstId(rest[0]?.id ?? null);
    setBusy(false);
    setDeleting(false);
    setToast(t("announcements.didDelete"));
    if (announcementId) {
      setMissing(announcementId); // so it isn't looked for
      back();
    }
  };

  const saved = (item, message) => {
    if (editing === "new") {
      setItems((current) => [...current, item].sort(order));
      setSearch("");
      go(item.id);
    } else {
      change(item);
    }
    setEditing(null);
    setToast(message);
  };

  const showsList = !isNarrow || !announcementId;

  if (failed) {
    return (
      <div className="ui-panes an-page">
        <div className="an-none" role="alert">
          <h2>{t("announcements.failed")}</h2>
          <button
            type="button"
            className="ui-button is-small"
            onClick={() => {
              setFailed(false);
              setAsked(asked + 1);
            }}
          >
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  if (!items) return <Skeleton isNarrow={isNarrow} showsList={showsList} />;

  const isEmpty = !items.length;
  const showsReader = open && (!isNarrow || announcementId);

  return (
    <div className="ui-panes an-page is-loaded">
      {(showsList || !open) && (
        <section
          className={`an-list ${isAdmin ? "is-office" : ""}`}
          aria-label={t("announcements.all")}
        >
          <header className="an-head">
            <h1>{t("announcements.title")}</h1>
            {canSend && (
              <IconButton
                icon={SquarePen}
                label={t("announcements.new")}
                onClick={() => setEditing("new")}
              />
            )}
          </header>
          {!isEmpty && (
            <div className="an-scroll">
              <SearchField
                className="an-search"
                label={t("announcements.search")}
                value={search}
                onChange={setSearch}
              />
              {rows.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  isAdmin={isAdmin}
                  isOpen={item === open}
                  isFresh={item.id > newestAtFirst}
                  onOpen={() => choose(item)}
                />
              ))}
              <div role="status">
                {query && !rows.length && !isSearching && (
                  <p className="an-no-results">
                    {t(searchFailed ? "common.checkConnection" : "announcements.noResults")}
                  </p>
                )}
              </div>
              {more && !query && (
                <button
                  type="button"
                  className="ui-link an-older"
                  disabled={busy}
                  onClick={showOlder}
                >
                  {t("announcements.showOlder")}
                </button>
              )}
            </div>
          )}
        </section>
      )}
      {showsReader && (
        <Reader
          item={open}
          isAdmin={isAdmin}
          onBack={isNarrow ? back : null}
          onFile={openFile}
          onEdit={() => setEditing(open)}
          onPin={pin}
          onDelete={() => setDeleting(true)}
        />
      )}
      {!showsReader && (!isNarrow || isEmpty) && (
        <div className="an-reader">
          {!isNarrow && <div className="an-head" />}
          {isEmpty && <Empty />}
        </div>
      )}

      {editing && (
        <AnnouncementSheet
          item={editing === "new" ? null : editing}
          ownClasses={isAdmin ? null : ownClasses}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
      {deleting && open && (
        <AlertDialog
          title={t("announcements.deleteTitle")}
          text={t(isAdmin ? "announcements.deleteForAll" : "announcements.deleteForClass")}
          left={{ label: t("common.cancel"), onClick: () => setDeleting(false) }}
          right={{
            label: (
              <Busy on={busy} text={t("common.deleting")}>
                {t("common.delete")}
              </Busy>
            ),
            onClick: remove,
            isDanger: true,
          }}
          busy={busy}
          onClose={() => setDeleting(false)}
        />
      )}
      <div role="status">
        {toast && (
          <Toast key={toast} isLong={toast === goneText()} onDone={() => setToast("")}>
            {toast}
          </Toast>
        )}
      </div>
    </div>
  );
}

export default Announcements;
