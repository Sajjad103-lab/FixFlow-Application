import React, { useState, useContext } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Session,
  Load,
  Form,
  Field,
  api,
  date,
  label,
  priorities,
} from "./shared";

export function Editor({ cats, r = {}, refresh }) {
  const navigate = useNavigate();
  async function save(data) {
    if (r.id) {
      await api("requests/" + r.id, data, "PATCH");
      refresh();
    } else {
      const created = await api("requests", data);
      navigate("/requests/" + created.id, { replace: true });
    }
  }
  return (
    <article>
      <h2>{r.id ? "Edit request" : "New request"}</h2>
      {cats.length === 0 ? (
        <p>No active categories. Contact your dispatcher.</p>
      ) : (
        <Form save={save} submit={r.id ? "Save changes" : "Submit request"}>
          <Field
            title="Title"
            name="title"
            defaultValue={r.title}
            minLength={5}
            maxLength={100}
          />
          <Field
            title="Description"
            name="description"
            area
            defaultValue={r.description}
            minLength={20}
            maxLength={1000}
            placeholder="Describe the problem in at least 20 characters"
          />
          <div className="pair">
            <Field
              title="Category"
              name="categoryId"
              defaultValue={r.categoryId}
              options={[
                ["", "Select category"],
                ...cats.map((c) => [c.id, c.name]),
              ]}
            />
            <Field
              title="Priority"
              name="priority"
              defaultValue={r.priority || "MEDIUM"}
              options={priorities}
            />
            <Field
              title="Building"
              name="building"
              defaultValue={r.building}
              minLength={2}
              maxLength={80}
            />
            <Field
              title="Room"
              name="room"
              defaultValue={r.room}
              maxLength={30}
            />
          </div>
        </Form>
      )}
    </article>
  );
}

function Actions({ r, cats, refresh }) {
  const { role } = useContext(Session);
  const [edit, toggle] = useState(false);
  const act = (action) => async (data) => {
    await api("requests/" + r.id + "/" + action, data);
    refresh();
  };
  if (role === "DISPATCHER" && r.status === "OPEN")
    return (
      <Load paths={["dashboard"]}>
        {(board) => {
          const choices = board.technicianWorkload.filter(
            (t) =>
              t.availableSlots && t.supportedCategoryIds.includes(r.categoryId),
          );
          return choices.length ? (
            <Form save={act("assign")} submit="Assign technician">
              <Field
                title="Available technicians"
                name="technicianId"
                options={choices.map((t) => [
                  t.technicianId,
                  t.fullName +
                    " · " +
                    t.activeJobs +
                    "/" +
                    t.capacity +
                    " jobs",
                ])}
              />
            </Form>
          ) : (
            <p>
              No technician has both the required specialty and an available
              slot.
            </p>
          );
        }}
      </Load>
    );
  if (role === "TECHNICIAN") {
    if (r.status === "ASSIGNED")
      return <Form save={act("start")} submit="Start work" />;
    if (r.status === "IN_PROGRESS")
      return (
        <Form save={act("resolve")} submit="Resolve request">
          <Field
            name="resolutionNote"
            title="Resolution note"
            area
            minLength={20}
            maxLength={1000}
            placeholder="Describe the repair in at least 20 characters"
          />
        </Form>
      );
  }
  if (role !== "REQUESTER") return null;
  if (r.status === "OPEN")
    return (
      <>
        <button onClick={() => toggle(!edit)}>
          {edit ? "Discard edits" : "Edit request"}
        </button>
        {edit ? (
          <Editor {...{ r, cats, refresh }} />
        ) : (
          <Form
            save={act("cancel")}
            submit="Cancel request"
            confirmText="Permanently cancel this request?"
          />
        )}
      </>
    );
  if (r.status === "RESOLVED")
    return (
      <>
        <Form save={act("close")} submit="Close request" />
        <details>
          <summary>Still having trouble?</summary>
          <Form save={act("reopen")} submit="Reopen request">
            <Field
              name="reason"
              title="Reason for reopening"
              minLength={10}
              maxLength={500}
            />
          </Form>
        </details>
      </>
    );
  if (r.status === "CLOSED" && !r.feedback)
    return (
      <Form save={act("feedback")} submit="Send feedback">
        <Field
          title="Rate the repair"
          name="rating"
          options={[
            ["", "Choose a rating"],
            ...[5, 4, 3, 2, 1].map((n) => [n, n + " / 5"]),
          ]}
        />
        <Field
          title="Comment (optional)"
          name="comment"
          required={false}
          maxLength={500}
        />
      </Form>
    );
  return null;
}

export function Details() {
  const { id } = useParams();
  if (!/^\d+$/.test(id)) return <Link to="/requests">Back to requests</Link>;
  return (
    <>
      <Link to="/requests">← Requests</Link>
      <Load paths={["requests/" + id, "categories"]}>
        {(r, cats, refresh) => (
          <div className="columns">
            <article>
              <header>
                <small>
                  Request #{id} · {label(r.priority)} priority
                </small>
                <span className={r.status}>{label(r.status)}</span>
              </header>
              <h1>{r.title}</h1>
              <small>
                {cats.find((c) => c.id === r.categoryId)?.name ||
                  "Category #" + r.categoryId}{" "}
                · {r.building} · {r.room}
              </small>
              <p>{r.description}</p>
              {r.assignment && (
                <p>
                  Assigned to <b>{r.assignment.technicianName}</b>
                </p>
              )}
              {r.resolutionNote && (
                <p>
                  <b>Resolution</b>
                  <br />
                  {r.resolutionNote}
                </p>
              )}
              {r.feedback && (
                <p>
                  <b>Feedback · {r.feedback.rating}/5</b>
                  <br />
                  {r.feedback.comment}
                </p>
              )}
              <Actions {...{ r, cats, refresh }} />
            </article>
            <article>
              <h2>Activity</h2>
              {r.history.map((h) => (
                <div className="event" key={h.id}>
                  <b>{label(h.newStatus)}</b>
                  <small>{date(h.createdAt)}</small>
                  {h.note}
                </div>
              ))}
            </article>
          </div>
        )}
      </Load>
    </>
  );
}

function Category({ category, c, refresh }) {
  const id = category?.categoryId;
  return (
    <details>
      <summary>
        {id
          ? category.categoryName +
            " · " +
            category.count +
            " requests" +
            (category.active ? "" : " · Inactive")
          : "Add category"}
      </summary>
      <Form
        submit={id ? "Save category" : "Create category"}
        save={async (data) => {
          if (id) data.active = data.active === "true";
          await api(
            id ? "categories/" + id : "categories",
            data,
            id ? "PATCH" : "POST",
          );
          refresh();
        }}
      >
        <Field
          title="Name"
          name="name"
          defaultValue={category?.categoryName}
          minLength={3}
          maxLength={50}
        />
        {(!id || c) && (
          <Field
            title="Description"
            name="description"
            defaultValue={c?.description}
            minLength={10}
            maxLength={300}
          />
        )}
        {id && (
          <Field
            title="Visibility"
            name="active"
            options={[
              [true, "Active"],
              [false, "Inactive"],
            ]}
            defaultValue={String(category.active)}
          />
        )}
      </Form>
    </details>
  );
}

export function Team({ categories }) {
  return (
    <>
      <h1>{categories ? "Categories" : "Technicians"}</h1>
      <Load
        paths={["dashboard", categories ? "categories" : "reports/technicians"]}
      >
        {(board, list, refresh) =>
          categories ? (
            <article>
              <Category refresh={refresh} />
              {board.countsByCategory.map((category) => (
                <Category
                  key={category.categoryId}
                  category={category}
                  c={list.find((c) => c.id === category.categoryId)}
                  refresh={refresh}
                />
              ))}
            </article>
          ) : (
            <div className="cards">
              {board.technicianWorkload.map((t) => {
                const rating = list.find(
                  (x) => x.technicianId === t.technicianId,
                );
                return (
                  <article key={t.technicianId}>
                    <h2>{t.fullName}</h2>
                    <small>
                      {board.countsByCategory
                        .filter((c) =>
                          t.supportedCategoryIds.includes(c.categoryId),
                        )
                        .map((c) => c.categoryName)
                        .join(" · ")}
                    </small>
                    <p>
                      {t.activeJobs} of {t.capacity} active jobs
                    </p>
                    <progress max={t.capacity} value={t.activeJobs} />
                    <p>
                      {rating?.feedbackCount
                        ? "★ " +
                          rating.averageRating +
                          " / 5 · " +
                          rating.feedbackCount +
                          " reviews"
                        : "No ratings yet"}
                    </p>
                  </article>
                );
              })}
            </div>
          )
        }
      </Load>
    </>
  );
}
