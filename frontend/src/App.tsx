import { useEffect, useState, type ReactNode } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import Loading from "./components/Loading/Loading";
import NavBar from "./components/NavBar/NavBar";
import HistoryPage from "./pages/HistoryPage";
import InsightsPage from "./pages/InsightsPage";
import LandingPage from "./pages/LandingPage";
import OverviewPage from "./pages/OverviewPage";
import ErrorPage from "./pages/ErrorPage";
import TransactionsPage from "./pages/TransactionsPage";
import { onSessionEnded } from "./api/http";
import { getCurrentUser, type CurrentUser } from "./api/session";
import AuthenticatedLayout from "./components/AuthenticatedLayout/AuthenticatedLayout";
import { CurrencyProvider } from "./context/CurrencyProvider";
import LoginPage from "./pages/LoginPage";
import RegistrationPage from "./pages/RegistrationPage";

type SessionState =
  | { status: "loading" }
  | { status: "logged-out" }
  | { status: "logged-in"; user: CurrentUser };

const SESSION_ENDED_NOTICE = "Your session ended. Sign in again.";
const ACCOUNT_CREATED_NOTICE = "Account created. Sign in to continue.";

function toSessionState(user: CurrentUser | null): SessionState {
  return user ? { status: "logged-in", user } : { status: "logged-out" };
}

function App() {
  const [session, setSession] = useState<SessionState>({ status: "loading" });
  // A line above the sign-in form that says why the user is there.
  const [notice, setNotice] = useState<string | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    let cancelled = false;
    getCurrentUser().then((user) => {
      if (!cancelled) setSession(toSessionState(user));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // While the user is signed in, a 401 from any page's data means the session ended: show the
  // sign-in page and say so. Nothing listens once signed out, so a late answer to a request sent
  // before a voluntary sign out cannot show the message.
  const isSignedIn = session.status === "logged-in";
  useEffect(() => {
    if (!isSignedIn) return;
    return onSessionEnded(() => {
      setNotice(SESSION_ENDED_NOTICE);
      setSession({ status: "logged-out" });
    });
  }, [isSignedIn]);

  // true when the signed-in user could be read. false after a login the server accepted means the
  // browser did not keep the session cookie.
  async function loadSession(): Promise<boolean> {
    const user = await getCurrentUser();
    setSession(toSessionState(user));
    if (user) setNotice(null);
    return user !== null;
  }

  if (session.status === "loading") {
    return <Loading />;
  }

  if (session.status === "logged-in") {
    const user = session.user;
    // Every signed-in page shares one layout: the main landmark and "Logged in as …". The pages
    // whose amounts are converted into a currency also get the currency dropdown.
    const signedIn = (page: ReactNode, showCurrency = false) => (
      <AuthenticatedLayout user={user} showCurrency={showCurrency}>
        {page}
      </AuthenticatedLayout>
    );
    // The chosen currency lives above the routes, so it stays when the user changes page.
    return (
      <CurrencyProvider>
        <NavBar
          user={session.user}
          onLoggedOut={() => setSession({ status: "logged-out" })}
        />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/signin" element={<Navigate to="/overview" replace />} />
          <Route path="/signup" element={<Navigate to="/overview" replace />} />
          <Route
            path="/overview"
            element={signedIn(<OverviewPage />, true)}
          />
          <Route
            path="/transactions"
            element={signedIn(<TransactionsPage />, true)}
          />
          <Route path="/insights" element={signedIn(<InsightsPage />, true)} />
          <Route path="/history" element={signedIn(<HistoryPage />, true)} />
          <Route path="*" element={<ErrorPage signedIn />} />
        </Routes>
      </CurrencyProvider>
    );
  }

  // The sign in and sign up pages are standalone cards with their own logo.
  const isAuthPage = pathname === "/signin" || pathname === "/signup";

  return (
    <>
      {!isAuthPage && <NavBar user={null} />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/signin"
          element={<LoginPage onLoggedIn={loadSession} notice={notice} />}
        />
        <Route
          path="/signup"
          element={
            <RegistrationPage
              onRegistered={() => {
                setNotice(ACCOUNT_CREATED_NOTICE);
                navigate("/signin");
              }}
            />
          }
        />
        <Route path="/overview" element={<Navigate to="/signin" replace />} />
        <Route path="/transactions" element={<Navigate to="/signin" replace />} />
        <Route path="/insights" element={<Navigate to="/signin" replace />} />
        <Route path="/history" element={<Navigate to="/signin" replace />} />
        <Route path="*" element={<ErrorPage signedIn={false} />} />
      </Routes>
    </>
  );
}

export default App;
