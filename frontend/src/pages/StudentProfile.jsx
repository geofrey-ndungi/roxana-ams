import { useState, useEffect } from "react";
import { Phone, Mail, ChevronDown } from "lucide-react";
import { Navigate, useOutletContext, useParams } from "react-router-dom";
import api from "../api/axios";
// import Header from "../components/Header";
import "./StudentProfile.css";

// The ring is an SVG circle with radius 40. Its edge length
// (circumference) is 2 * pi * 40, about 251. We split that edge
// into one arc per status (present, absent, late, excused), and
// each arc is as long as that status's share of the days.
const RING_CIRCUMFERENCE = 2 * Math.PI * 40;

// A tiny gap between arcs so the colours do not touch.
const RING_GAP = 2;

// Below this attendance rate the percentage turns rust.
const LOW_RATE_THRESHOLD = 75;

const statTiles = [
  { key: "PRESENT", label: "Present", dot: "dot-present", ring: "ring-seg-present" },
  { key: "ABSENT", label: "Absent", dot: "dot-absent", ring: "ring-seg-absent" },
  { key: "LATE", label: "Late", dot: "dot-late", ring: "ring-seg-late" },
  { key: "EXCUSED", label: "Excused", dot: "dot-excused", ring: "ring-seg-excused" },
];

// Counts a number up from 0 to "target" so the percentage grows
// together with the ring. It is skipped when the person has asked
// their device for less motion.
function useCountUp(target, duration = 1000) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) {
      setValue(target);
      return undefined;
    }

    let frame;
    const startTime = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // fast start, soft landing
      setValue(target * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

function ProfileSkeleton() {
  return (
    <>
      <div className="profile-card skeleton-card">
        <div className="profile-hero">
          <div className="skeleton-circle"></div>
          <div style={{ flex: 1 }}>
            <div
              className="skeleton-bar"
              style={{ width: "50%", height: 22 }}
            ></div>
            <div
              className="skeleton-bar"
              style={{ width: "30%", marginTop: 12 }}
            ></div>
          </div>
        </div>
      </div>

      <div className="profile-card skeleton-card">
        <div
          className="skeleton-bar"
          style={{ width: "30%", height: 18, marginBottom: 20 }}
        ></div>
        <div className="attendance-layout">
          <div className="skeleton-block" style={{ height: 170 }}></div>
          <div className="stat-tiles">
            <div className="skeleton-block"></div>
            <div className="skeleton-block"></div>
            <div className="skeleton-block"></div>
            <div className="skeleton-block"></div>
          </div>
        </div>
      </div>

      <div className="profile-card skeleton-card">
        <div
          className="skeleton-bar"
          style={{ width: "25%", height: 18, marginBottom: 20 }}
        ></div>
        <div className="skeleton-block"></div>
      </div>
    </>
  );
}

function StudentProfile() {
  const { studentId } = useParams();
  const { user } = useOutletContext();
  const [profileResult, setProfileResult] = useState({
    key: null,
    profile: null,
    error: "",
  });
  const [infoOpen, setInfoOpen] = useState(true);
  const profileKey = studentId || "self";
  const profile =
    profileResult.key === profileKey ? profileResult.profile : null;
  const error = profileResult.key === profileKey ? profileResult.error : "";

  useEffect(() => {
    if (studentId && user?.role !== "ADMIN") return undefined;

    let active = true;

    const loadProfile = async () => {
      try {
        const endpoint = studentId
          ? `/students/${studentId}/profile/`
          : "/profile/me/";
        const response = await api.get(endpoint);
        if (active) {
          setProfileResult({
            key: profileKey,
            profile: response.data,
            error: "",
          });
        }
      } catch (err) {
        if (active) {
          setProfileResult({
            key: profileKey,
            profile: null,
            error: studentId
              ? "Failed to load this student's profile."
              : "Failed to load your profile.",
          });
          console.error(err);
        }
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [studentId, user?.role, profileKey]);

  // Turns "Ian Mwangi" into "IM", used when there is no photo.
  const getInitials = (name) => {
    if (!name) return "?";
    const parts = name.trim().split(" ");
    const first = parts[0]?.[0] || "";
    const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
    return (first + last).toUpperCase();
  };

  // Attendance maths. Until the data arrives we use zeros, so these
  // lines never crash on a null profile.
  const counts = profile?.attendance || {
    PRESENT: 0,
    ABSENT: 0,
    LATE: 0,
    EXCUSED: 0,
  };
  const totalRecorded = Object.values(counts).reduce((sum, n) => sum + n, 0);

  // We count Late as "attended", since the student did come to school.
  const attended = counts.PRESENT + counts.LATE;
  const rate = totalRecorded ? (attended / totalRecorded) * 100 : 0;
  const rateIsLow = totalRecorded > 0 && rate < LOW_RATE_THRESHOLD;
  const shownRate = useCountUp(rate);

  // One arc per status. "start" is how far round the circle the arc
  // begins, which is the total length of the arcs before it.
  let ringUsed = 0;
  const ringSegments = totalRecorded
    ? statTiles
        .map((tile) => {
          const length = (counts[tile.key] / totalRecorded) * RING_CIRCUMFERENCE;
          const segment = { key: tile.key, className: tile.ring, length, start: ringUsed };
          ringUsed += length;
          return segment;
        })
        .filter((segment) => segment.length > 0)
    : [];

  // Turns "2012-03-05" into "5 March 2012". UTC is set so the day
  // can't shift by one depending on the browser's time zone.
  const formatDate = (isoDate) => {
    if (!isoDate) return null;
    return new Date(isoDate).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  // One entry per row in the Personal Information card.
  const infoRows = profile
    ? [
        { label: "Name", value: profile.full_name },
        { label: "Admission number", value: profile.admission_number },
        { label: "Gender", value: profile.gender },
        { label: "Residence", value: profile.residence },
        { label: "Date of birth", value: formatDate(profile.date_of_birth) },
      ]
    : [];

  if (studentId && user?.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  return (
    <>
      <div className="profile-bg">
        <div className="profile-page">
          {error && <p className="profile-error">{error}</p>}
          {!error && !profile && <ProfileSkeleton />}

          {profile && (
            <>
              {/* Hero */}
              <div className="profile-card">
                <div className="profile-hero">
                  {profile.photo ? (
                    <img
                      src={profile.photo}
                      alt={profile.full_name}
                      className="profile-avatar"
                    />
                  ) : (
                    <div className="profile-avatar profile-avatar-fallback">
                      {getInitials(profile.full_name)}
                    </div>
                  )}

                  <div className="profile-details">
                    <div className="profile-name-row">
                      <h1 className="profile-name">{profile.full_name}</h1>
                      {profile.school_class && (
                        <span className="profile-pill">
                          {profile.school_class} · {profile.academic_year}
                        </span>
                      )}
                    </div>
                    <div className="profile-username">@{profile.username}</div>
                    {!profile.school_class && (
                      <div className="profile-username">
                        Not enrolled in a class yet
                      </div>
                    )}
                  </div>
                </div>

                {/* Personal Information (dropdown) */}
                <div className="profile-card">
                  <button
                    type="button"
                    className="info-toggle"
                    onClick={() => setInfoOpen(!infoOpen)}
                    aria-expanded={infoOpen}
                  >
                    <span className="profile-card-title">
                      Personal Information
                    </span>
                    <ChevronDown
                      size={18}
                      strokeWidth={1.75}
                      className={`info-chevron ${infoOpen ? "open" : ""}`}
                    />
                  </button>

                  <div
                    className={`info-collapse ${infoOpen ? "" : "is-collapsed"}`}
                    aria-hidden={!infoOpen}
                  >
                    <div className="info-collapse-inner">
                      <div className="info-grid">
                        {infoRows.map((row) => (
                          <div key={row.label}>
                            <div className="info-label">{row.label}</div>
                            <div
                              className={`info-value ${row.value ? "" : "info-empty"}`}
                            >
                              {row.value || "Not provided"}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Attendance */}
              <div className="profile-card">
                <div className="profile-card-head">
                  <div>
                    <h2 className="profile-card-title">Attendance</h2>
                    <div className="profile-caption">
                      {totalRecorded} {totalRecorded === 1 ? "day" : "days"}{" "}
                      recorded
                    </div>
                  </div>
                </div>

                <div className="attendance-layout">
                  <div className="ring-panel">
                    <div className="ring-wrap">
                      <svg viewBox="0 0 100 100">
                        <circle
                          className="ring-track"
                          cx="50"
                          cy="50"
                          r="40"
                          fill="transparent"
                          strokeWidth="8"
                        />
                        <defs>
                          {/* A white circle that "draws itself" and
                              uncovers the coloured arcs as it goes. */}
                          <mask
                            id="ring-reveal-mask"
                            maskUnits="userSpaceOnUse"
                            x="0"
                            y="0"
                            width="100"
                            height="100"
                          >
                            <circle
                              className="ring-reveal"
                              cx="50"
                              cy="50"
                              r="40"
                              fill="transparent"
                              stroke="white"
                              strokeWidth="14"
                              strokeDasharray={RING_CIRCUMFERENCE}
                            />
                          </mask>
                        </defs>
                        <g mask="url(#ring-reveal-mask)">
                        {ringSegments.map((segment) => (
                          <circle
                            key={segment.key}
                            className={segment.className}
                            cx="50"
                            cy="50"
                            r="40"
                            fill="transparent"
                            strokeWidth="8"
                            strokeDasharray={`${Math.max(
                              segment.length - RING_GAP,
                              0.5,
                            )} ${RING_CIRCUMFERENCE}`}
                            strokeDashoffset={-segment.start}
                          />
                        ))}
                        </g>
                      </svg>
                      <div className="ring-center">
                        <span
                          className={`ring-value ${rateIsLow ? "ring-value-low" : ""}`}
                        >
                          {totalRecorded ? `${shownRate.toFixed(1)}%` : "--"}
                        </span>
                        <span className="ring-label">Rate</span>
                      </div>
                    </div>
                  </div>

                  <div className="stat-tiles">
                    {statTiles.map((tile) => (
                      <div className="stat-tile" key={tile.key}>
                        <div className="stat-tile-top">
                          <span>{tile.label}</span>
                          <span className={`stat-dot ${tile.dot}`}></span>
                        </div>
                        <div>
                          <span className="stat-number">
                            {counts[tile.key]}
                          </span>
                          <span className="stat-unit">
                            {counts[tile.key] === 1 ? "day" : "days"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Guardians */}
              <div className="profile-card">
                <div className="profile-card-head">
                  <h2 className="profile-card-title">Guardians</h2>
                  <span className="profile-pill">
                    {profile.guardians.length}{" "}
                    {profile.guardians.length === 1 ? "contact" : "contacts"}
                  </span>
                </div>

                {profile.guardians.length === 0 ? (
                  <div className="guardian-empty">
                    No guardian details added yet.
                  </div>
                ) : (
                  profile.guardians.map((guardian, index) => (
                    <div className="guardian-row" key={index}>
                      <div className="guardian-info">
                        <div className="guardian-name-line">
                          <span className="guardian-name">{guardian.name}</span>
                          <span className="profile-pill">
                            {guardian.relationship}
                          </span>
                        </div>
                        <div className="guardian-contact">
                          <span>{guardian.phone_number}</span>
                          {guardian.email && <span>{guardian.email}</span>}
                        </div>
                      </div>

                      <div className="guardian-actions">
                        <a
                          className="icon-btn"
                          href={`tel:${guardian.phone_number}`}
                          aria-label={`Call ${guardian.name}`}
                        >
                          <Phone size={18} strokeWidth={1.75} />
                        </a>
                        {guardian.email && (
                          <a
                            className="icon-btn"
                            href={`mailto:${guardian.email}`}
                            aria-label={`Email ${guardian.name}`}
                          >
                            <Mail size={18} strokeWidth={1.75} />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default StudentProfile;