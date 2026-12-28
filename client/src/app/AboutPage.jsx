// Hi
import Icon from "../shared/Icon.jsx";

const team = [
  {
    name: "Ihfaz Rashid Sadat",
    work: "Prescriptions, schedules, stock and pharmacies",
  },
  {
    name: "Faraaz Jamil Chowdhury",
    work: "Cabinet, label information, ingredient check and Ask",
  },
  {
    name: "Sahir Jawad Chowdhury",
    work: "Care team, doses, missed doses and reports",
  },
];

// What MediMate is, and who made it. The only page with the team's names.
export default function AboutPage() {
  return (
    <div className="stack">
      <a className="text-link" href="#/account">
        <Icon name="chevron-left" size={18} />
        Account
      </a>
      <h1>About MediMate</h1>
      <p className="text readable">
        MediMate helps patients and caregivers keep track of medicines. It is a
        student project for CSE471. Use made-up details only, and ask a doctor
        or pharmacist for medical advice.
      </p>
      <section className="stack" aria-label="Team">
        <h2 className="section-title">Team</h2>
        <ul className="team-grid">
          {team.map((person) => (
            <li key={person.name} className="card">
              <strong>{person.name}</strong>
              <span className="small">{person.work}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
