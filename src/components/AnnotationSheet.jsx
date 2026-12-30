import React, { useEffect, useState } from 'react';

export default function AnnotationSheet({
  restaurant,
  allRestaurants,
  visitsByPlace,
  lists,
  onClose,
  onSaveVisit,
  onToggleList,
  onCreateList
}) {
  const existingVisit = visitsByPlace[restaurant.place_id];
  const [score, setScore] = useState(existingVisit ? existingVisit.score : 8.4);
  const [comment, setComment] = useState(existingVisit ? existingVisit.comment : '');
  const [newListName, setNewListName] = useState('');
  const [savedFeedback, setSavedFeedback] = useState('');

  useEffect(() => {
    const current = visitsByPlace[restaurant.place_id];
    setScore(current ? current.score : 8.4);
    setComment(current ? current.comment : '');
    setSavedFeedback('');
  }, [restaurant.place_id, visitsByPlace]);

  const benchmark = allRestaurants.find(
    (r) =>
      r.place_id !== restaurant.place_id &&
      visitsByPlace[r.place_id] &&
      (r.category === restaurant.category || r.city === restaurant.city)
  );
  const benchmarkScore = benchmark ? visitsByPlace[benchmark.place_id].score : null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSaveVisit(restaurant.place_id, {
      score: Number(score),
      comment: comment.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
      snapshot: {
        category: restaurant.category,
        priceTier: restaurant.priceTier
      }
    });
    setSavedFeedback('Nota guardada y orden actualizado');
  };

  const handleNewList = (e) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    onCreateList(trimmed, restaurant.place_id);
    setNewListName('');
  };

  return (
    <article className="annotation-sheet" aria-label={`Ficha de ${restaurant.name}`}>
      <header className="sheet-header">
        <button type="button" className="text-action" onClick={onClose}>
          Volver al indice
        </button>
        <span className="sheet-status">
          {restaurant.openNow ? 'Abierto ahora' : 'Cerrado a esta hora'}
        </span>
      </header>

      <div className="sheet-title-row">
        <span className="sheet-big-score">{restaurant.displayIndex}</span>
        <div>
          <h2 className="sheet-name">{restaurant.name}</h2>
          <p className="sheet-submeta">
            {restaurant.category} en {restaurant.neighborhood}, ticket medio {restaurant.avgTicket}
          </p>
        </div>
      </div>

      <p className="sheet-description">{restaurant.description}</p>
      <p className="sheet-reason">{restaurant.reason}</p>

      <section className="sheet-block">
        <h3 className="sheet-heading">Guardar en tus listas</h3>
        <div className="list-toggles">
          {Object.entries(lists).map(([listName, ids]) => {
            const active = ids.includes(restaurant.place_id);
            return (
              <button
                key={listName}
                type="button"
                className={`list-choice ${active ? 'is-selected' : ''}`}
                onClick={() => onToggleList(listName, restaurant.place_id)}
              >
                {active ? `En ${listName}` : `Guardar en ${listName}`}
              </button>
            );
          })}
        </div>
        <form className="inline-list-form" onSubmit={handleNewList}>
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="Crear otra lista personal..."
            aria-label="Nombre de la nueva lista"
          />
          <button type="submit" className="text-action">
            Crear lista
          </button>
        </form>
      </section>

      <form className="sheet-block" onSubmit={handleSubmit}>
        <div className="score-row">
          <label htmlFor="visit-score" className="sheet-heading">
            Tu nota de visita
          </label>
          <output htmlFor="visit-score" className="score-readout">
            {Number(score).toFixed(1).replace('.', ',')}
          </output>
        </div>

        <input
          id="visit-score"
          type="range"
          min="1"
          max="10"
          step="0.1"
          value={score}
          onChange={(e) => {
            setScore(parseFloat(e.target.value));
            setSavedFeedback('');
          }}
          className="score-slider"
        />

        {benchmark && benchmarkScore !== null && (
          <div className="comparison-strip">
            <span>
              Referencia: diste un {benchmarkScore.toFixed(1).replace('.', ',')} a {benchmark.name}.
            </span>
            <div className="comparison-actions">
              <button
                type="button"
                className="text-action"
                onClick={() => setScore(Math.min(10, +(benchmarkScore + 0.4).toFixed(1)))}
              >
                Me gusto mas
              </button>
              <button
                type="button"
                className="text-action"
                onClick={() => setScore(Math.max(1, +(benchmarkScore - 0.4).toFixed(1)))}
              >
                Se quedo por debajo
              </button>
            </div>
          </div>
        )}

        <label htmlFor="visit-notes" className="sheet-heading">
          Que pedir o recordar la proxima vez
        </label>
        <textarea
          id="visit-notes"
          rows="4"
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
            setSavedFeedback('');
          }}
          placeholder="Ej. Arroz seco excelente, barra tranquila al mediodia, pedir media de mollejas."
        />

        <div className="sheet-submit-row">
          <button type="submit" className="primary-stamp-btn">
            Guardar nota
          </button>
          {savedFeedback && <span className="saved-confirmation">{savedFeedback}</span>}
        </div>
      </form>
    </article>
  );
}
