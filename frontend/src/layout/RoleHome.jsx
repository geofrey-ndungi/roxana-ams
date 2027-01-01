import { Navigate, useOutletContext } from "react-router-dom";

// Where each role lands when they go to "/" (for example, right after login).
function RoleHome() {
  const { user } = useOutletContext();

  if (["ADMIN", "TEACHER", "STUDENT"].includes(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Navigate to="/subjects" replace />;
}

export default RoleHome;
