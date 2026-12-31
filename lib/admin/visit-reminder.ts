import { visitLabel, type VisitRow } from "../showroom.ts";
import { buyerWhatsApp } from "./checkout-presentation.ts";

/** One text for the panel home and «Turnos». */
export const visitReminderUrl = (visit: Pick<VisitRow, "name" | "phone" | "starts_at">) =>
  buyerWhatsApp(visit, `Te esperamos el ${visitLabel(visit.starts_at)} en el showroom. Si no podés venir, avisanos por acá.`).whatsappUrl;
