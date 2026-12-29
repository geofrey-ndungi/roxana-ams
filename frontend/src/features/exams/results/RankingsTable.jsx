function RankingsTable({ rankings }) {
  if (rankings.length === 0) return null;

  return (
    <div className="ex-rankings">
      <h3>Rankings available to you</h3>
      <div className="ex-table-wrap">
        <table className="ex-table">
          <thead>
            <tr><th>Ranking</th><th>Student</th><th>Rank</th><th>Average</th></tr>
          </thead>
          <tbody>
            {rankings.map((row, index) => (
              <tr key={`${row.type}-${row.subject || "class"}-${row.student_id}-${index}`}>
                <td>{row.type === "CLASS" ? "Overall class" : row.subject_name}</td>
                <td>{row.student_name}</td>
                <td>{row.rank}</td>
                <td>{row.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default RankingsTable;
