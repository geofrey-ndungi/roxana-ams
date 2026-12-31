import { Link } from "react-router-dom";
import PageMessage from "./PageMessage";

// Instead of the page of one student, teacher or class, when there is nothing to show.
// problem: "missing" when it doesn't exist, or "offline" when it couldn't be loaded.
// name: "student". list and listPath: "students" and the page with all of them.
function LoadProblem({ problem, name, list, listPath, icon, retrying, onRetry }) {
  if (problem === "missing") {
    return (
      <PageMessage
        icon={icon || "person"}
        title={`${name[0].toUpperCase()}${name.slice(1)} not found`}
      >
        <Link className="ui-button is-primary" to={listPath}>
          See all {list}
        </Link>
      </PageMessage>
    );
  }
  return (
    <PageMessage icon="offline" title={`Couldn’t load this ${name}`}>
      <button
        type="button"
        className="ui-button is-primary"
        disabled={retrying}
        aria-busy={retrying}
        onClick={onRetry}
      >
        {retrying ? "Loading" : "Try again"}
      </button>
    </PageMessage>
  );
}

export default LoadProblem;
