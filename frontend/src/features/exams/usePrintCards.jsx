import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import logo from "../../assets/logo.png";
import ReportCardPaper from "./ReportCardPaper";

// Prints report cards, one on each page. Returns the pages to put in the page, which
// only show on paper, and print({ exam, students, title }). The title is the name
// that the browser gives the file when someone saves it as a PDF.
function usePrintCards() {
  const [job, setJob] = useState(null);

  useEffect(() => {
    if (!job) return undefined;
    let active = true;
    const pageTitle = document.title;
    const finish = () => setJob(null);
    window.addEventListener("afterprint", finish);

    // Without this the first print could miss the logo
    const image = new Image();
    image.src = logo;
    image
      .decode()
      .catch(() => {})
      .then(() => {
        if (!active) return;
        document.title = job.title;
        window.print();
      });
    return () => {
      active = false;
      document.title = pageTitle;
      window.removeEventListener("afterprint", finish);
    };
  }, [job]);

  const pages =
    job &&
    createPortal(
      <div className="rp-pages">
        {job.students.map((student) => (
          <ReportCardPaper key={student.enrollment} exam={job.exam} student={student} />
        ))}
      </div>,
      document.body,
    );
  return [pages, setJob];
}

export default usePrintCards;
