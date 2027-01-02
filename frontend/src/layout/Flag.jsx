const FLAGS = {
  // The United Kingdom
  en: (
    <>
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
      <path
        d="M0 0L30 20L28.5 22.2L-1.5 2.2zM60 40L30 20L31.5 17.8L61.5 37.8zM60 0L30 20L28.5 17.8L58.5 -2.2zM0 40L30 20L31.5 22.2L1.5 42.2z"
        fill="#C8102E"
      />
      <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="13.3" />
      <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="8" />
    </>
  ),
  // Kenya
  sw: (
    <>
      <rect width="60" height="40" fill="#fff" />
      <rect width="60" height="12" fill="#000" />
      <rect y="14" width="60" height="12" fill="#BB0000" />
      <rect y="28" width="60" height="12" fill="#006600" />
      <path d="M21 6L39 34M39 6L21 34" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M30 6C38 13 38 27 30 34C22 27 22 13 30 6z" fill="#BB0000" />
      <path
        d="M25.8 11.5C23.2 17 23.2 23 25.8 28.5C27.6 23.5 27.6 16.5 25.8 11.5zM34.2 11.5C36.8 17 36.8 23 34.2 28.5C32.4 23.5 32.4 16.5 34.2 11.5z"
        fill="#000"
      />
      <path d="M30 8.5V13.5M30 26.5V31.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cx="30" cy="20" rx="1.7" ry="3.8" fill="#fff" />
    </>
  ),
};

// The small flag beside a language. code: "en" or "sw"
function Flag({ code }) {
  return (
    <svg className="flag" viewBox="0 0 60 40" aria-hidden="true">
      {FLAGS[code]}
    </svg>
  );
}

export default Flag;
