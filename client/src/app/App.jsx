// The whole app. It shows the sign-in page, or the menu with the open page.
import { useCallback, useEffect, useRef, useState } from "react";
import MessageProvider from "../shared/MessageProvider.jsx";
import { useRefresh } from "../shared/useRefresh.js";
import AccountPage from "../features/account/AccountPage.jsx";
import AboutPage from "./AboutPage.jsx";
import PageContent from "./PageContent.jsx";
import SideMenu from "./SideMenu.jsx";
import SignInPage from "./SignInPage.jsx";
import { getVisibleSections, pageLink } from "./navigation.js";
import { usePageAddress } from "./usePageAddress.js";
import { useSession } from "./useSession.js";
import { useTheme } from "./useTheme.js";

export default function App() {
  const session = useSession();
  const theme = useTheme();

  if (!session.isReady) {
    return (
      <p className="connecting" role="status">
        Connecting…
      </p>
    );
  }
  if (!session.user) return <SignInPage session={session} theme={theme} />;
  return (
    <MessageProvider>
      <SignedInApp session={session} theme={theme} />
    </MessageProvider>
  );
}

function SignedInApp({ session, theme }) {
  const { user, api, refreshUser } = session;
  const address = usePageAddress();
  // Remember the choice by number. The list can change order when a patient is
  // added, and the app must not switch patients by itself.
  const [patientId, setPatientId] = useState(user.patients[0]?.id);

  // An owner can give or remove access at any time, so look again now and then.
  // If that fails, the page simply keeps what it has.
  const checkAccess = useCallback(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);
  useRefresh(checkAccess);

  const patient =
    user.patients.find((choice) => choice.id === patientId) || user.patients[0];
  const sections = getVisibleSections(patient?.permissions);

  const isAccountPage = address.sectionId === "account";
  const isAboutPage = address.sectionId === "about";
  const isMenuPage = !isAccountPage && !isAboutPage;
  // An unknown address opens the first page this person is allowed to see.
  const section =
    sections.find((choice) => choice.id === address.sectionId) || sections[0];
  const page =
    section?.pages.find((choice) => choice.id === address.pageId) ||
    section?.pages[0];

  function choosePatient(id) {
    setPatientId(id);
    // A medicine or record in the address belongs to the previous patient.
    if (address.detail) {
      window.location.hash = pageLink(section.id, page.id);
    }
  }

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          // The address after "#" is used for pages, so move the focus instead.
          event.preventDefault();
          document.getElementById("main-content").focus();
        }}
      >
        Skip to main content
      </a>
      <SideMenu
        sections={sections}
        activeSectionId={isMenuPage ? section?.id : null}
        user={user}
        patient={patient}
        onChoosePatient={choosePatient}
        theme={theme}
      />
      <main id="main-content" className="main" tabIndex={-1}>
        {isAccountPage && <AccountPage session={session} patient={patient} />}
        {isAboutPage && <AboutPage />}
        {isMenuPage && !page && <NothingToOpen />}
        {isMenuPage && page && (
          <>
            <h1>{section.label}</h1>
            {section.pages.length > 1 && (
              <PageTabs section={section} activePageId={page.id} />
            )}
            <PageContent
              pageId={page.id}
              detail={address.detail}
              option={address.option}
              api={api}
              user={user}
              patient={patient}
            />
          </>
        )}
      </main>
    </div>
  );
}

function PageTabs({ section, activePageId }) {
  const tabs = useRef(null);

  // On a phone the tabs can be wider than the screen. Show the open one.
  useEffect(() => {
    const activeTab = tabs.current.querySelector("[aria-current]");
    activeTab?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [activePageId]);

  return (
    <nav className="tabs" aria-label={section.label + " pages"} ref={tabs}>
      {section.pages.map((page) => (
        <a
          key={page.id}
          href={pageLink(section.id, page.id)}
          aria-current={page.id === activePageId ? "page" : undefined}
        >
          {page.label}
        </a>
      ))}
    </nav>
  );
}

function NothingToOpen() {
  return (
    <div className="empty">
      <h1>Nothing to show yet</h1>
      <p>
        You have no patient to view. Ask the patient’s owner to give you access,
        then sign in again.
      </p>
    </div>
  );
}
