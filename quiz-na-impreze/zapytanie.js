// Formularz zapytania o quiz. Wysyła je na serwer pokojów (server/src/biuro.js), a właściciel strony czyta je w /panel.

import { httpBase } from "../assets/js/sync.js";
import { ADMINISTRATOR, KONTAKT } from "./ustawienia.js";

const form = document.getElementById("formularz");
const error = document.getElementById("blad");
const sent = document.getElementById("wyslane");
const button = form.querySelector("[type=submit]");

// Ta sama reguła jest na serwerze.
const isContact = (text) => /^\S+@\S+\.\S+$/.test(text) || (/^[+\d\s()-]+$/.test(text) && text.replace(/\D/g, "").length >= 9);

const failed = `Nie udało się wysłać zapytania. Spróbuj jeszcze raz albo napisz na ${KONTAKT}.`;
const errors = {
  kontakt: "Podaj adres e-mail albo numer telefonu, żebyśmy mogli odpisać.",
  limit: `Dostaliśmy dziś za dużo zapytań. Napisz na ${KONTAKT} albo spróbuj jutro.`,
};

function showError(text) {
  error.textContent = text;
  form.kontakt.setAttribute("aria-invalid", text === errors.kontakt);
  if (text === errors.kontakt) form.kontakt.focus();
}

if (ADMINISTRATOR && KONTAKT && httpBase()) {
  document.getElementById("nieczynne").hidden = true;
  // Liczba dni jest też w KEEP_DAYS na serwerze.
  document.getElementById("dane").textContent =
    `Twoje dane dostaje ${ADMINISTRATOR} (${KONTAKT}), tylko po to, żeby odpowiedzieć na zapytanie. ` +
    "Są na serwerach Cloudflare i znikają po około 90 dniach. Możesz wcześniej poprosić o wgląd, poprawienie albo usunięcie, " +
    "a także złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych. Podanie danych jest dobrowolne, ale bez kontaktu nie odpiszemy.";
  form.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]));
  if (!isContact(data.kontakt)) return showError(errors.kontakt);
  showError("");
  button.disabled = true;
  try {
    // Bez nagłówka application/json, żeby przeglądarka nie wysyłała najpierw osobnego pytania o zgodę.
    const response = await fetch(`${httpBase()}/zapytanie`, { method: "POST", body: JSON.stringify(data) });
    const result = await response.json();
    if (!response.ok) return showError(errors[result.error] ?? failed);
    form.hidden = true;
    sent.textContent = `Dziękujemy, zapytanie dotarło. Odezwiemy się: ${data.kontakt}.`;
    sent.hidden = false;
    sent.focus();
  } catch {
    showError(failed);
  } finally {
    button.disabled = false;
  }
});
