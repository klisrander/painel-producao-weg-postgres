"use client";
import { useState } from "react";
import type { Locale } from "@panel/contracts";
import { helpContent } from "../lib/help-content";
import type { T } from "./panel";

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function Help({ t, locale }: { t: T; locale: Locale }) {
  const [search, setSearch] = useState("");
  const guide = helpContent[locale],
    query = normalize(search.trim());
  const topics = guide.topics.filter((topic) =>
    normalize([topic.title, ...topic.steps, topic.note].join(" ")).includes(
      query,
    ),
  );
  const questions = guide.questions.filter((faq) =>
    normalize(faq.question + " " + faq.answer).includes(query),
  );
  return (
    <div className="help-guide">
      <div className="help-heading">
        <p>{t("helpIntro")}</p>
        <label className="field help-search">
          <span>{t("helpSearch")}</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("helpSearch")}
          />
        </label>
      </div>
      <div className="help-layout">
        <aside className="help-aside">
          <p className="eyebrow">{t("helpTopics")}</p>
          <nav className="help-topics" aria-label={t("helpTopics")}>
            {topics.map((topic) => (
              <a key={topic.id} href={"#help-" + topic.id}>
                {topic.title}
              </a>
            ))}
            {questions.length > 0 && <a href="#help-faq">{t("faq")}</a>}
          </nav>
        </aside>
        <div className="help-articles" aria-live="polite">
          {!topics.length && !questions.length && (
            <p className="notice">{t("helpEmpty")}</p>
          )}
          {topics.map((topic) => (
            <article className="card" key={topic.id} id={"help-" + topic.id}>
              <h2>{topic.title}</h2>
              <ol>
                {topic.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="help-note">{topic.note}</p>
            </article>
          ))}
          {questions.length > 0 && (
            <section className="card help-faq" id="help-faq">
              <h2>{t("faq")}</h2>
              {questions.map((faq) => (
                <details key={faq.question} open={!!query || undefined}>
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
