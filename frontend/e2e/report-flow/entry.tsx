import { createRoot } from "react-dom/client";
import ReportView from "../../src/app/(protected)/diagnoses/[id]/report-view";
import { BackLink } from "../../src/app/(protected)/diagnoses/[id]/solve-parts";
import type { Diagnosis } from "../../src/lib/diagnosis-api";

// The real report screen (state, loading, arrival) in a plain page: the
// test puts the diagnosis on window and answers GET /report itself.
const flow = (window as unknown as { reportFlow: { diagnosis: Diagnosis } })
  .reportFlow;
createRoot(document.getElementById("flow")!).render(
  <div className="sv">
    <BackLink href="/history" label="지난 기록" />
    <ReportView diagnosis={flow.diagnosis} from="history" />
  </div>,
);
