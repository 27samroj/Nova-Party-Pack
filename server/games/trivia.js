// Brain Blast — fast-fire multiple-choice quiz show for 1–10 players.
// 6 questions, 15 seconds each, 5-second reveal. Correct answers are stored in
// `state.key` and stripped by view() until the reveal phase.

const TOTAL_QUESTIONS = 6;
const QUESTION_SECONDS = 15;
const REVEAL_SECONDS = 5;

// { q, choices: [4], answer: index, category }. Answers are stable facts.
const QUESTION_BANK = [
  // Science
  { category: 'Science', q: 'Which gas do plants mainly absorb from the air for photosynthesis?', choices: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'], answer: 1 },
  { category: 'Science', q: 'What is the chemical symbol for gold?', choices: ['Go', 'Au', 'Ag', 'Gd'], answer: 1 },
  { category: 'Science', q: 'How many bones are in the adult human body?', choices: ['186', '206', '226', '246'], answer: 1 },
  { category: 'Science', q: 'Which force keeps a satellite in orbit around Earth?', choices: ['Magnetism', 'Gravity', 'Friction', 'Air pressure'], answer: 1 },
  // Space
  { category: 'Space', q: 'Which planet is known as the Red Planet?', choices: ['Venus', 'Jupiter', 'Mars', 'Mercury'], answer: 2 },
  { category: 'Space', q: 'Which star is the closest to Earth besides the Sun?', choices: ['Proxima Centauri', 'Sirius', 'Polaris', 'Betelgeuse'], answer: 0 },
  { category: 'Space', q: 'How many planets are in our solar system?', choices: ['7', '8', '9', '10'], answer: 1 },
  { category: 'Space', q: 'What is the galaxy that contains our solar system called?', choices: ['Andromeda', 'Whirlpool', 'Milky Way', 'Sombrero'], answer: 2 },
  // Geography
  { category: 'Geography', q: 'What is the capital of Japan?', choices: ['Osaka', 'Tokyo', 'Kyoto', 'Seoul'], answer: 1 },
  { category: 'Geography', q: 'Which is the largest ocean on Earth?', choices: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], answer: 3 },
  { category: 'Geography', q: 'Which desert is the largest hot desert in the world?', choices: ['Gobi', 'Kalahari', 'Sahara', 'Mojave'], answer: 2 },
  { category: 'Geography', q: 'Mount Kilimanjaro is in which country?', choices: ['Kenya', 'Tanzania', 'Ethiopia', 'Uganda'], answer: 1 },
  { category: 'Geography', q: 'What is the capital of Canada?', choices: ['Toronto', 'Vancouver', 'Montreal', 'Ottawa'], answer: 3 },
  // Movies
  { category: 'Movies', q: 'Who directed the 1993 movie Jurassic Park?', choices: ['James Cameron', 'Steven Spielberg', 'Ridley Scott', 'George Lucas'], answer: 1 },
  { category: 'Movies', q: 'What is the name of the snow queen in Disney\'s Frozen?', choices: ['Aurora', 'Elsa', 'Ariel', 'Merida'], answer: 1 },
  { category: 'Movies', q: 'In The Matrix, which pill does Neo take?', choices: ['Blue', 'Red', 'Green', 'Yellow'], answer: 1 },
  { category: 'Movies', q: 'Which movie features the line "I\'ll be back"?', choices: ['Rocky', 'The Terminator', 'Die Hard', 'Predator'], answer: 1 },
  // Music
  { category: 'Music', q: 'How many strings does a standard guitar have?', choices: ['Four', 'Five', 'Six', 'Seven'], answer: 2 },
  { category: 'Music', q: 'Which instrument has 88 keys?', choices: ['Organ', 'Piano', 'Harpsichord', 'Accordion'], answer: 1 },
  { category: 'Music', q: 'Which band recorded Bohemian Rhapsody?', choices: ['The Beatles', 'Queen', 'Led Zeppelin', 'Pink Floyd'], answer: 1 },
  { category: 'Music', q: 'In music, what does "forte" mean?', choices: ['Soft', 'Fast', 'Loud', 'Slow'], answer: 2 },
  // History
  { category: 'History', q: 'Which ancient civilization built the Great Pyramids of Giza?', choices: ['Romans', 'Greeks', 'Egyptians', 'Persians'], answer: 2 },
  { category: 'History', q: 'Who was the first person to walk on the Moon?', choices: ['Buzz Aldrin', 'Yuri Gagarin', 'Neil Armstrong', 'Michael Collins'], answer: 2 },
  { category: 'History', q: 'The Berlin Wall fell in which year?', choices: ['1979', '1989', '1991', '1999'], answer: 1 },
  // Tech
  { category: 'Tech', q: 'What year did the first iPhone launch?', choices: ['2005', '2007', '2009', '2010'], answer: 1 },
  { category: 'Tech', q: 'What does HTML stand for?', choices: ['HyperText Markup Language', 'High Tech Modern Language', 'Hyperlink Text Management Language', 'Home Tool Markup Language'], answer: 0 },
  { category: 'Tech', q: 'Who co-founded Microsoft with Bill Gates?', choices: ['Steve Jobs', 'Paul Allen', 'Steve Wozniak', 'Larry Page'], answer: 1 },
  { category: 'Tech', q: 'Wi-Fi is commonly used for what?', choices: ['Charging batteries', 'Wireless networking', 'Printing photos', 'Cooling processors'], answer: 1 },
  // Food
  { category: 'Food', q: 'Which spice comes from crocus flowers?', choices: ['Cinnamon', 'Saffron', 'Cumin', 'Paprika'], answer: 1 },
  { category: 'Food', q: 'What is the main ingredient in guacamole?', choices: ['Tomato', 'Avocado', 'Cucumber', 'Zucchini'], answer: 1 },
  { category: 'Food', q: 'Which fruit is known for having its seeds on the outside?', choices: ['Blueberry', 'Strawberry', 'Cherry', 'Grape'], answer: 1 },
  { category: 'Food', q: 'Which grain is the key ingredient in sushi?', choices: ['Wheat', 'Rice', 'Barley', 'Corn'], answer: 1 },
  // Animals
  { category: 'Animals', q: 'What is the largest mammal on Earth?', choices: ['African elephant', 'Blue whale', 'Giraffe', 'Orca'], answer: 1 },
  { category: 'Animals', q: 'How many legs does a spider have?', choices: ['Six', 'Eight', 'Ten', 'Twelve'], answer: 1 },
  { category: 'Animals', q: 'Which bird is known for mimicking human speech?', choices: ['Penguin', 'Parrot', 'Ostrich', 'Owl'], answer: 1 },
  { category: 'Animals', q: 'A group of lions is called a what?', choices: ['Pack', 'Herd', 'Pride', 'Flock'], answer: 2 },
  // Sports
  { category: 'Sports', q: 'How many players from one team are on the court in a standard basketball game?', choices: ['Four', 'Five', 'Six', 'Seven'], answer: 1 },
  { category: 'Sports', q: 'In tennis, what is a score of zero called?', choices: ['Nil', 'Love', 'Duck', 'Blank'], answer: 1 },
  { category: 'Sports', q: 'How often are the Summer Olympic Games normally held?', choices: ['Every two years', 'Every three years', 'Every four years', 'Every five years'], answer: 2 },
  // Art
  { category: 'Art', q: 'Who painted the Mona Lisa?', choices: ['Vincent van Gogh', 'Pablo Picasso', 'Leonardo da Vinci', 'Claude Monet'], answer: 2 },
  { category: 'Art', q: 'Which colours are the primary colours in traditional painting?', choices: ['Red, yellow, blue', 'Red, green, blue', 'Cyan, magenta, yellow', 'Black, white, grey'], answer: 0 },
  { category: 'Art', q: 'Who painted The Starry Night?', choices: ['Claude Monet', 'Vincent van Gogh', 'Salvador Dali', 'Frida Kahlo'], answer: 1 },
];

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function allOnlineAnswered(state) {
  const online = state.players.filter((p) => !state.offline[p.id]);
  return online.length > 0 && online.every((p) => p.answered);
}

/** Close the current question, score it, and enter the reveal phase. */
function closeQuestion(state) {
  if (state.phase !== 'question') return;
  const correctIndex = state.key[state.questionIndex];
  const frac = clamp(state.timeLeft / QUESTION_SECONDS, 0, 1);
  const gain = Math.round((500 + 500 * frac) / 10) * 10;
  for (const p of state.players) {
    const right = p.answered && p.choice === correctIndex;
    p.correct = right;
    p.lastGain = right ? gain : 0;
    p.score += p.lastGain;
    if (right) p.correctCount += 1;
  }
  state.phase = 'reveal';
  state.timeLeft = REVEAL_SECONDS;
}

function nameList(names) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function finish(state) {
  const order = state.order || [];
  const orderOf = (p) => {
    const i = order.indexOf(p.id);
    return i === -1 ? 999 : i;
  };
  const sorted = state.players
    .slice()
    .sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || orderOf(a) - orderOf(b));
  state.results = sorted.map((p) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    score: p.score,
    label: `${p.correctCount} correct`,
  }));
  const topScore = sorted[0]?.score ?? 0;
  if (topScore <= 0) {
    state.headline = 'Nobody scored a single point. Bold strategy, team!';
  } else {
    const leaders = sorted.filter((p) => p.score === topScore);
    if (leaders.length > 1) {
      state.headline = `${nameList(leaders.map((p) => p.name))} tie for first place with ${topScore.toLocaleString()} points!`;
    } else {
      state.headline = `${sorted[0].name} wins Brain Blast with ${topScore.toLocaleString()} points!`;
    }
  }
  state.phase = 'over';
  state.timeLeft = 0;
}

/** Leave the reveal: go to the next question or finish the game. */
function advanceFromReveal(state) {
  if (state.phase !== 'reveal') return;
  if (state.questionIndex + 1 < state.totalQuestions) {
    state.questionIndex += 1;
    state.phase = 'question';
    state.timeLeft = QUESTION_SECONDS;
    state.answeredCount = 0;
    for (const p of state.players) {
      p.answered = false;
      p.choice = null;
      p.lastGain = 0;
      p.correct = null;
    }
  } else {
    finish(state);
  }
}

export default {
  create(players) {
    const picks = shuffle(QUESTION_BANK)
      .slice(0, TOTAL_QUESTIONS)
      .map(({ q, choices, answer, category }) => {
        // Shuffle the option order every game so answers cannot be memorised by position.
        const order = shuffle([0, 1, 2, 3]);
        return {
          q,
          choices: order.map((i) => choices[i]),
          answer: order.indexOf(answer),
          category,
        };
      });
    const list = (players || []).map((p) => ({
      id: p.id,
      name: p.name || 'Player',
      avatar: p.avatar || '👾',
      color: p.color || '#22d3ee',
      score: 0,
      answered: false,
      choice: null,
      lastGain: 0,
      correct: null,
      correctCount: 0,
    }));
    return {
      type: 'trivia',
      phase: 'question',
      questionIndex: 0,
      totalQuestions: TOTAL_QUESTIONS,
      secondsPerQuestion: QUESTION_SECONDS,
      revealSeconds: REVEAL_SECONDS,
      timeLeft: QUESTION_SECONDS,
      questions: picks.map(({ q, choices, category }) => ({ q, choices: [...choices], category })),
      key: picks.map((p) => p.answer),
      players: list,
      order: list.map((p) => p.id),
      answeredCount: 0,
      offline: {},
      results: null,
      headline: null,
    };
  },

  onAction(state, playerId, action) {
    if (!action || action.type !== 'answer') return;
    if (state.phase !== 'question') return;
    const player = state.players.find((p) => p.id === playerId);
    if (!player || player.answered) return;
    const choice = action.choice;
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return;

    player.choice = choice;
    player.answered = true;
    state.answeredCount = state.players.filter((p) => p.answered).length;
    if (allOnlineAnswered(state)) closeQuestion(state);
  },

  onTick(state, dt) {
    if (state.phase !== 'question' && state.phase !== 'reveal') return false;
    const prevPhase = state.phase;
    const prevTenths = Math.round(state.timeLeft * 10);
    state.timeLeft = Math.max(0, state.timeLeft - dt);

    if (state.timeLeft <= 0) {
      if (state.phase === 'question') closeQuestion(state);
      else advanceFromReveal(state);
      return true;
    }
    return state.phase !== prevPhase || Math.round(state.timeLeft * 10) !== prevTenths;
  },

  onLeave(state, playerId) {
    if (!state.offline) state.offline = {};
    state.offline[playerId] = true;
    if (state.phase === 'question' && allOnlineAnswered(state)) closeQuestion(state);
  },

  onRejoin(state, playerId) {
    if (state.offline) delete state.offline[playerId];
  },

  // playerId === null is the host screen (big screen). It never gets the answer
  // key before the reveal, and nobody's pick is shown until then either.
  view(state, playerId) {
    const revealed = state.phase === 'reveal' || state.phase === 'over';
    const own = state.players.find((p) => p.id === playerId) || null;
    const out = { ...state };
    out.viewerId = playerId ?? null;
    out.offline = { ...(state.offline || {}) };
    out.players = state.players.map((p) => {
      const row = {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        score: p.score,
        answered: p.answered,
        // Nobody sees other players' picks until the reveal; you always see your own.
        choice: revealed || p.id === playerId ? p.choice : null,
        lastGain: revealed ? p.lastGain : 0,
        correct: revealed ? p.correct : null,
      };
      if (revealed) row.correctCount = p.correctCount;
      return row;
    });
    if (revealed) out.key = state.key.slice();
    else delete out.key;
    out.you = {
      choice: own ? own.choice : null,
      answered: own ? own.answered : false,
      lastGain: revealed && own ? own.lastGain : 0,
      correct: revealed && own ? own.correct : null,
    };
    return out;
  },
};
