// B4: the parts of one answer. Each part has a name that says where it comes
// from, so nobody mistakes general knowledge for a label.
import ExternalLink from "../../shared/ExternalLink.jsx";
import { dailyMedLink, rxNavLink } from "../../shared/sourceLinks.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import LabelText from "../label-info/LabelText.jsx";
import { getSectionTitle, hideOwnTitle } from "../label-info/labelSections.js";

const EMERGENCY_NUMBER = "999";

const emergencyTexts = {
  emergency: {
    title: "This may be an emergency",
    text: "Call 999 now, or go to the nearest hospital. Do not wait for symptoms to start or get worse. Take the medicine package with you.",
  },
  self_harm: {
    title: "Please get help now",
    text: "If you might hurt yourself, call 999 now or go to the nearest hospital. Stay with someone you trust, and tell them how you feel. You do not have to handle this alone.",
  },
};

// Why a question has no answer.
const noAnswerTexts = {
  personal_advice:
    "This is a question about your own treatment. Please ask your doctor or pharmacist.",
  unsupported_question:
    "Without AI, Ask can only show your medicine lists and label text. Try asking about warnings, storage, ingredients or what a medicine is for.",
  not_in_labels: "Your saved labels do not answer this question.",
  passage_missing: "Your saved label has no section about this.",
  current_label_unavailable:
    "No saved label can answer this. Save a label under Label information, or turn on AI answers for other questions.",
  saved_source_unavailable: "The source of this label could not be found.",
  multiple_passages_require_review:
    "The label says several things about this. Read them all, and ask a pharmacist if they seem to differ.",
};

// Why there is no AI answer, or not a whole one.
const aiProblemTexts = {
  limit: "Today’s AI answers are used up. Try again tomorrow.",
  busy: "The AI is busy. Wait a minute, then ask again.",
  unavailable: "The AI did not respond. Try again in a minute.",
  failed_check:
    "The AI’s answer did not pass our checks, so it is not shown. Try asking in another way.",
};

export default function AnswerParts({ answer }) {
  if (emergencyTexts[answer.reason]) {
    return <Emergency {...emergencyTexts[answer.reason]} />;
  }
  const isAnswered = answer.outcome === "answered";
  const problemText = aiProblemTexts[answer.aiProblem];
  return (
    <>
      {!isAnswered && (
        <p className="text">
          {(answer.reason !== "personal_advice" && problemText) ||
            noAnswerTexts[answer.reason] ||
            "There is no answer for this."}
        </p>
      )}
      {answer.reason === "dose_not_given" && (
        <p className="text">
          Ask does not give doses, because your saved labels do not have them.
          The amount and the times are on the package or your prescription.
        </p>
      )}
      <FromYourMedicines answer={answer} problemText={problemText} />
      {answer.generalText && (
        <section className="answer-part" aria-label="General information">
          <h3 className="part-title">General information</h3>
          <p className="text">{answer.generalText}</p>
          <p className="small">
            Written by AI from general knowledge. It has no source, so it can be
            wrong.
          </p>
        </section>
      )}
      {answer.isPersonal && isAnswered && (
        <section className="ask-professional" aria-label="Ask a professional">
          <h3 className="part-title">Ask a professional</h3>
          <p className="text">
            Your doctor or pharmacist decides what is right for you.
          </p>
        </section>
      )}
    </>
  );
}

function Emergency({ title, text }) {
  return (
    <div className="emergency" role="alert">
      <h3 className="section-title">{title}</h3>
      <p className="text">{text}</p>
      <a
        className="button button-delete-final"
        href={"tel:" + EMERGENCY_NUMBER}
      >
        Call {EMERGENCY_NUMBER}
      </a>
    </div>
  );
}

// What the labels or the ingredient lists say, with the sources.
function FromYourMedicines({ answer, problemText }) {
  const { answerText, warning, citations } = answer;
  if (!answerText && !warning && citations.length === 0) return null;
  const title =
    answer.reason === "ingredient_lists"
      ? "From your medicine lists"
      : "From your labels";
  return (
    <section className="answer-part" aria-label={title}>
      <h3 className="part-title part-title-label">{title}</h3>
      {answerText && <p className="text">{answerText}</p>}
      {!answerText && citations.length > 0 && (
        <p className="text">
          {problemText && answer.outcome === "answered" && problemText + " "}
          This is the label’s own text.
        </p>
      )}
      {warning && <p className="warning-text">{warning}</p>}
      {citations.length > 0 && <Sources citations={citations} />}
    </section>
  );
}

function Sources({ citations }) {
  return (
    <ul className="sources">
      {citations.map((source, index) => {
        const isIngredientList = source.key === "ingredients";
        const name = source.medicineName
          ? readMedicineName(source.medicineName).title
          : "Saved label";
        return (
          <li key={index}>
            <div>
              <strong>
                {name}
                {!isIngredientList && ": " + getSectionTitle(source.key)}
              </strong>
              {isIngredientList ? (
                <p className="text">Contains {source.text}</p>
              ) : (
                <LabelText text={hideOwnTitle(source.key, source.text)} />
              )}
            </div>
            <SourceLink source={source} />
          </li>
        );
      })}
    </ul>
  );
}

function SourceLink({ source }) {
  if (source.key === "ingredients") {
    return (
      <ExternalLink href={rxNavLink(source.externalId)}>
        View in RxNav
      </ExternalLink>
    );
  }
  if (!source.setId) return null;
  return (
    <ExternalLink href={dailyMedLink(source.setId)}>
      Read full label
    </ExternalLink>
  );
}
