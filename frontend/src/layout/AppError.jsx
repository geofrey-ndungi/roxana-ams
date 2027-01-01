import PageMessage from "../components/PageMessage";

// Instead of the whole app, when a page breaks
function AppError() {
  return (
    <main className="ui-page is-message" style={{ minHeight: "100dvh" }}>
      <PageMessage icon="door" title="Something went wrong">
        <a className="ui-button is-primary" href="/">
          Open the app again
        </a>
      </PageMessage>
    </main>
  );
}

export default AppError;
