function ExamNotFound({ title, message, onBack }) {
  return (
    <section className="ex-admin-empty ex-admin-list-card">
      <h2>{title}</h2>
      <p>{message}</p>
      <button type="button" className="ex-admin-pill-button" onClick={onBack}>
        Back to exam list
      </button>
    </section>
  );
}

export default ExamNotFound;
