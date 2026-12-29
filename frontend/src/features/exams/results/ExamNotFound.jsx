function ExamNotFound({ onBack }) {
  return (
    <section className="ui-message">
      <h2>Examination not found</h2>
      <button type="button" className="ui-button" onClick={onBack}>
        All examinations
      </button>
    </section>
  );
}

export default ExamNotFound;
