import { useState } from "react";
import Icon from "../shared/Icon.jsx";
import ThemeButton from "./ThemeButton.jsx";
import { pageLink } from "./navigation.js";

// The main menu. On a phone, the links become a bar at the bottom and the less
// common ones move behind "More".
export default function SideMenu({
  sections,
  activeSectionId,
  user,
  patient,
  onChoosePatient,
  theme,
}) {
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  return (
    <aside className="side-menu">
      <div className="logo">
        <span className="logo-mark">
          <Icon name="pill" />
        </span>
        MediMate
      </div>

      <nav
        className={isMoreOpen ? "menu-links is-open" : "menu-links"}
        aria-label="Main menu"
      >
        {sections.map((section) => (
          <a
            key={section.id}
            href={pageLink(section.id, section.pages[0].id)}
            className={section.isExtra ? "menu-link is-extra" : "menu-link"}
            aria-current={section.id === activeSectionId ? "page" : undefined}
            onClick={() => setIsMoreOpen(false)}
          >
            <Icon name={section.icon} />
            {section.label}
          </a>
        ))}
        <button
          type="button"
          className="menu-link menu-more"
          aria-expanded={isMoreOpen}
          onClick={() => setIsMoreOpen(!isMoreOpen)}
        >
          <Icon name="more" />
          More
        </button>
      </nav>

      <div className="menu-account">
        {user.patients.length > 1 && (
          <label className="patient-choice">
            <span>Patient</span>
            <select
              value={patient?.id || ""}
              onChange={(event) => onChoosePatient(event.target.value)}
            >
              {user.patients.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.displayName}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="account-row">
          <a className="account-link" href="#/account">
            <span className="account-name">{user.displayName}</span>
            <span className="account-role">Account</span>
          </a>
          <ThemeButton isDark={theme.isDark} onToggle={theme.toggleTheme} />
        </div>
      </div>
    </aside>
  );
}
