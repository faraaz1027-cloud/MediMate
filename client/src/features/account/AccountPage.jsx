// Account: your own name, the patients you look after, and who may help.
// Shared by all features.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import CareTeamAccess from "./CareTeamAccess.jsx";
import PatientNames from "./PatientNames.jsx";
import ProfileForm from "./ProfileForm.jsx";

export default function AccountPage({ session, patient }) {
  const { user, api, refreshUser, signOut } = session;
  const [signOutError, setSignOutError] = useState(null);

  async function leave() {
    setSignOutError(null);
    try {
      await signOut();
      // The next person starts on the first page.
      window.location.hash = "";
    } catch (error) {
      setSignOutError(error);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Account</h1>
        <Button onClick={leave}>Sign out</Button>
      </div>
      {signOutError && <Notice>{signOutError.message}</Notice>}
      <PageColumns
        side={
          patient?.role === "owner" && (
            <CareTeamAccess key={patient.id} api={api} patient={patient} />
          )
        }
      >
        <ProfileForm api={api} user={user} onSaved={refreshUser} />
        <PatientNames
          key={patient?.id}
          api={api}
          patient={patient}
          onSaved={refreshUser}
        />
        <a className="text-link" href="#/about">
          About MediMate
        </a>
      </PageColumns>
    </>
  );
}
