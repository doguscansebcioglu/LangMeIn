import type {
  CefrLevel,
  GrammarProgress,
  GrammarUnit,
  LanguageCode,
} from '../domain/types';

interface UnitSeed {
  slug: string;
  title: string;
  summary: string;
  keyRule: string;
  commonTrap: string;
}

function buildUnits(
  language: LanguageCode,
  specs: Record<CefrLevel, readonly UnitSeed[]>
): GrammarUnit[] {
  const result: GrammarUnit[] = [];
  for (const level of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const) {
    specs[level].forEach((seed, idx) => {
      result.push({
        id: `${language}-${level.toLowerCase()}-${seed.slug}`,
        language,
        level,
        order: idx + 1,
        title: seed.title,
        summary: seed.summary,
        keyRule: seed.keyRule,
        commonTrap: seed.commonTrap,
      });
    });
  }
  return result;
}

const ENGLISH_UNITS = buildUnits('en', {
  A1: [
    {
      slug: 'to-be-pronouns',
      title: 'To Be & Personal Pronouns',
      summary: 'Introduce yourself, state age, and ask simple identity questions.',
      keyRule: 'Use am/is/are (not have) for states and age ("I am 25").',
      commonTrap: 'Dropping dummy subject "it" ("Is cold" -> "It is cold").',
    },
    {
      slug: 'articles-a-an-the',
      title: 'Articles: a / an / the / zero',
      summary: 'Distinguish first-time singular mentions from specific or general concepts.',
      keyRule: 'Singular jobs and first mentions take a/an by sound; general concepts omit "the".',
      commonTrap: 'Saying "She is doctor" or "I love the music" for general concepts.',
    },
    {
      slug: 'present-simple-do-does',
      title: 'Present Simple Questions & Negatives',
      summary: 'Describe daily habits and ask routine questions using do/does.',
      keyRule: 'He/she/it uses does/doesn\'t + base verb (drop -s after does).',
      commonTrap: 'Keeping -s in negatives ("She doesn\'t likes coffee").',
    },
  ],
  A2: [
    {
      slug: 'past-simple',
      title: 'Past Simple & did/didn\'t',
      summary: 'Narrate finished yesterday or weekend stories clearly.',
      keyRule: 'Use V-ed/irregular past in positives, but base verb after did/didn\'t.',
      commonTrap: 'Writing "Did you went?" instead of "Did you go?".',
    },
    {
      slug: 'going-to-vs-will',
      title: 'Future Intentions: going to vs. will',
      summary: 'Separate prior plans from instant offers or spontaneous decisions.',
      keyRule: 'Use going to for prior plans/visible clues; will for on-the-spot offers.',
      commonTrap: 'Using Present Simple for spontaneous offers instead of "I\'ll help you".',
    },
    {
      slug: 'prepositions-in-on-at',
      title: 'Time & Place Prepositions (in / on / at)',
      summary: 'Express exact times, days, dates, and locations smoothly.',
      keyRule: 'at = exact point/clock, on = days/surfaces, in = months/years/enclosed spaces.',
      commonTrap: 'Saying "in Monday" or "at the morning".',
    },
  ],
  B1: [
    {
      slug: 'present-perfect-vs-past',
      title: 'Present Perfect vs. Past Simple',
      summary: 'Link past experiences and ongoing timelines to the present moment.',
      keyRule: 'Present Perfect connects to now (since, for, already, yet); Past Simple takes finished time.',
      commonTrap: 'Using Present Simple with "since" ("I work here since 2023").',
    },
    {
      slug: 'conditionals-1-2',
      title: 'Real & Unreal Conditionals (1st / 2nd)',
      summary: 'Express likely plans and imaginary present hypotheticals.',
      keyRule: '1st: If + present -> will; 2nd: If + past simple -> would + base verb.',
      commonTrap: 'Putting "would" inside the "if" clause ("If I would have time...").',
    },
    {
      slug: 'relative-clauses',
      title: 'Defining Relative Clauses (who, which, that)',
      summary: 'Describe people and objects smoothly inside one sentence.',
      keyRule: 'Use who/that for people and which/that for things; avoid repeating "it/he" after.',
      commonTrap: 'Adding redundant object pronoun ("The book that I bought it").',
    },
  ],
  B2: [
    {
      slug: 'narrative-past-perfect',
      title: 'Narrative Tenses & Past Perfect',
      summary: 'Sequence earlier background events smoothly inside past stories.',
      keyRule: 'Past Perfect (had + V3) marks what happened BEFORE another past event.',
      commonTrap: 'Using Past Simple for every clause regardless of time order.',
    },
    {
      slug: 'mixed-conditionals',
      title: 'Third & Mixed Conditionals',
      summary: 'Reflect on past hypotheticals and their present consequences.',
      keyRule: 'If + had V3 -> would have V3 (past result) OR would + base (present result).',
      commonTrap: 'Dropping "have" in the past conditional main clause.',
    },
    {
      slug: 'phrasal-verbs-gerunds',
      title: 'Prepositional Phrases & Gerunds',
      summary: 'Sound natural with to + V-ing expressions and core phrasal verbs.',
      keyRule: 'Preposition "to" in look forward to / get used to takes V-ing gerund.',
      commonTrap: 'Saying "I look forward to meet you" instead of "meeting you".',
    },
  ],
  C1: [
    {
      slug: 'cleft-focus',
      title: 'Cleft Sentences for Emphasis',
      summary: 'Highlight exact reasons or actors persuasively.',
      keyRule: 'Frame emphasis cleanly with "What really surprised me was..." or "It was X who...".',
      commonTrap: 'Missing agreement after "What" subject clauses.',
    },
    {
      slug: 'negative-inversion',
      title: 'Negative & Restrictive Inversion',
      summary: 'Add rhetorical weight in formal or emphatic speech.',
      keyRule: 'Opening with Rarely / Not only / Never requires auxiliary-subject inversion.',
      commonTrap: 'Forgetting "do/did/have" inversion ("Not only she finished...").',
    },
    {
      slug: 'hedging-modals',
      title: 'Past Modals of Deduction & Hedging',
      summary: 'Evaluate evidence carefully without sounding overly blunt.',
      keyRule: 'Contrast certainty (must have) vs possibility (might/could have) vs criticism (should have).',
      commonTrap: 'Confusing "mustn\'t have" with "couldn\'t/can\'t have".',
    },
  ],
  C2: [
    {
      slug: 'collocation-register',
      title: 'Collocational Nuance & Register Control',
      summary: 'Pair verbs/nouns naturally and shift tone effortlessly.',
      keyRule: 'Prefer natural phrasal/collocational chunks over overly stiff literal phrasing.',
      commonTrap: 'Mixing casual slang with academic nominalizations in one clause.',
    },
    {
      slug: 'ellipsis-substitution',
      title: 'Spoken Ellipsis & Substitution',
      summary: 'Sound concise and native with so/not/auxiliaries.',
      keyRule: 'Avoid repeating full clauses using auxiliary echoes ("I think so", "She might have").',
      commonTrap: 'Over-repeating entire predicates in fast conversation.',
    },
    {
      slug: 'rhetorical-understatement',
      title: 'Subtle Pragmatics, Irony & Hedged Disagreement',
      summary: 'Disagree diplomatically and convey nuanced subtext.',
      keyRule: 'Soften critique via "I\'m not entirely convinced..." or "That might be slightly optimistic".',
      commonTrap: 'Direct imperative disagreements sounding accidentally abrupt.',
    },
  ],
});

const GERMAN_UNITS = buildUnits('de', {
  A1: [
    {
      slug: 'v2-word-order',
      title: 'V2 Word Order & Verb Conjugation',
      summary: 'Build natural German statements without misplacing the verb.',
      keyRule: 'The conjugated verb ALWAYS stays in Position 2, even when time/place starts the sentence.',
      commonTrap: 'Saying "Heute ich gehe ins Kino" instead of "Heute gehe ich ins Kino".',
    },
    {
      slug: 'nominativ-akkusativ',
      title: 'Nominativ vs. Akkusativ (der -> den)',
      summary: 'Mark subjects vs direct objects accurately on masculine nouns.',
      keyRule: 'Only masculine changes from Nominativ (der/ein) to Akkusativ (den/einen).',
      commonTrap: 'Keeping "der" after haben/sehen/brauchen ("Ich habe ein Hund").',
    },
    {
      slug: 'separable-modals',
      title: 'Modal Verbs & Sentence Bracket (Satzklammer)',
      summary: 'Express wishes/abilities using können & möchten.',
      keyRule: 'Conjugated modal sits in Position 2; infinitive verb moves to the very end.',
      commonTrap: 'Placing two verbs side-by-side ("Ich möchte lernen Deutsch").',
    },
  ],
  A2: [
    {
      slug: 'perfekt-haben-sein',
      title: 'Perfekt Conversational Past (haben vs. sein)',
      summary: 'Talk naturally about yesterday using spoken German past tense.',
      keyRule: 'Motion/state-change verbs take sein + Partizip II at the end; others take haben.',
      commonTrap: 'Using haben with gehen/fahren/kommen ("Ich habe gegangen").',
    },
    {
      slug: 'dativ-case',
      title: 'Dativ Case & Core Dativ Prepositions',
      summary: 'Use indirect objects and mit/nach/zu/bei/von cleanly.',
      keyRule: 'Dativ articles: dem (m/n), der (f), den + -n on plural nouns.',
      commonTrap: 'Using "Ich bin kalt" instead of Dativ "Mir ist kalt".',
    },
    {
      slug: 'weil-dass-subordinate',
      title: 'Subordinate Clauses with weil / dass / wenn',
      summary: 'Give reasons and connect conditions smoothly.',
      keyRule: 'Subordinating conjunctions (weil, dass, wenn) push the finite verb to the clause end.',
      commonTrap: 'Keeping V2 order after weil ("Weil ich habe keine Zeit").',
    },
  ],
  B1: [
    {
      slug: 'prateritum-storytelling',
      title: 'Präteritum for Modals, haben/sein & Narration',
      summary: 'Use concise past forms (war, hatte, wollte, konnte) fluently.',
      keyRule: 'In speech, use Präteritum for sein/haben/modals even inside Perfekt stories.',
      commonTrap: 'Constructing clunky Perfekt forms for sein/haben instead of war/hatte.',
    },
    {
      slug: 'two-way-prepositions',
      title: 'Two-Way Prepositions (Wo? vs. Wohin?)',
      summary: 'Distinguish static location from directional movement with in/auf/an.',
      keyRule: 'Static location (Wo?) = Dativ; directional movement (Wohin?) = Akkusativ.',
      commonTrap: 'Confusing auf dem Tisch (lying) vs auf den Tisch (putting).',
    },
    {
      slug: 'konjunktiv-ii-polite',
      title: 'Konjunktiv II (könnte, hätte, wäre, würde)',
      summary: 'Make polite requests and express imaginary situations.',
      keyRule: 'Use hätte/wäre/könnte directly instead of always wrapping in "würde".',
      commonTrap: 'Saying "würde sein" instead of natural "wäre".',
    },
  ],
  B2: [
    {
      slug: 'adjective-declension',
      title: 'Adjective Endings Across Cases',
      summary: 'Decline adjectives naturally after der, ein, and zero articles.',
      keyRule: 'If the article already shows case/gender clearly, adjective takes weak -e/-en.',
      commonTrap: 'Adding -es/-er twice when the article already carries the signal.',
    },
    {
      slug: 'passiv-vorgang-zustand',
      title: 'Passive Voice & Modal Passive',
      summary: 'Focus on actions and processes rather than who did them.',
      keyRule: 'werden + Partizip II marks active process; Modal + Partizip II + werden.',
      commonTrap: 'Confusing werden-Passive with Zustandspassiv (sein + Partizip II).',
    },
    {
      slug: 'modal-particles',
      title: 'Modal Particles (doch, mal, halt, ja)',
      summary: 'Add warmth, friendliness, and natural spoken attitude.',
      keyRule: 'Particles sit in the midfield after pronouns and shift emotional tone, not literal meaning.',
      commonTrap: 'Translating modal particles literally as time adverbs.',
    },
  ],
  C1: [
    {
      slug: 'extended-participles',
      title: 'Extended Participle Attributes & Nominalstil',
      summary: 'Compress dense relative info cleanly in professional German.',
      keyRule: 'Place modifiers between the article and noun, declined to match the noun.',
      commonTrap: 'Losing case agreement between article and distant head noun.',
    },
    {
      slug: 'passiv-ersatz',
      title: 'Passive Alternatives (sich lassen / sein + zu)',
      summary: 'Express feasibility concisely without heavy werden chains.',
      keyRule: '"Das lässt sich machen" = That can be done; "Es ist zu beachten" = must be noted.',
      commonTrap: 'Misplacing "zu" or forgetting reflexive "sich".',
    },
    {
      slug: 'konjunktiv-i',
      title: 'Konjunktiv I Reported Speech',
      summary: 'Report claims neutrally in journalism and formal contexts.',
      keyRule: 'Use 3rd-person stem + -e (er sei, sie habe, es gehe); fall back to Konjunktiv II on ties.',
      commonTrap: 'Using Indikativ where neutrality/distance from claim is needed.',
    },
  ],
  C2: [
    {
      slug: 'tekamolo-stylistics',
      title: 'TeKaMoLo Nuance & Topicalization Focus',
      summary: 'Shape sentence emphasis effortlessly via word-order fronting.',
      keyRule: 'Fronting any adverbial/object shifts conversational spotlight while preserving V2.',
      commonTrap: 'Rigid Subject-first phrasing losing rhetorical naturalness.',
    },
    {
      slug: 'complex-connectors',
      title: 'Formal Concessive & Causal Connectors',
      summary: 'Distinguish zumal, insofern, obgleich, ungeachtet naturally.',
      keyRule: 'Match each connector\'s exact syntax type (subordinating, V2 adverb, or Genitiv prep).',
      commonTrap: 'Treating V2 connectors like "insofern" or "deshalb" as verb-final.',
    },
    {
      slug: 'idiomatic-particles',
      title: 'Layered Modal Particles & DACH Pragmatics',
      summary: 'Combine particles (doch mal, ja wohl) for near-native tone.',
      keyRule: 'Observe fixed particle ordering (ja/doch before mal/eben) in natural speech.',
      commonTrap: 'Scrambling particle order inside spontaneous turns.',
    },
  ],
});

const SPANISH_UNITS = buildUnits('es', {
  A1: [
    {
      slug: 'ser-vs-estar',
      title: 'Ser vs. Estar (DOCTOR vs. PLACE)',
      summary: 'Split permanent essence/identity from location and temporary states.',
      keyRule: 'Estar ALWAYS marks physical location (except event venues) and current states/emotions.',
      commonTrap: 'Saying "Soy en casa" or "Soy cansado" instead of "Estoy...".',
    },
    {
      slug: 'present-gender-agreement',
      title: 'Present Tense & Gender/Number Agreement',
      summary: 'Conjugate -ar/-er/-ir verbs and match articles & adjectives.',
      keyRule: 'Drop redundant subject pronouns once verb endings clearly identify yo/tú/nosotros.',
      commonTrap: 'Forgetting plural adjective agreement ("casas blanco" -> "casas blancas").',
    },
    {
      slug: 'gustar-tener-idioms',
      title: 'Gustar & Core Tener Idioms',
      summary: 'Express likes, hunger, age, and temperature naturally.',
      keyRule: 'With gustar, agree the verb with the thing liked (me gusta el café / me gustan los libros).',
      commonTrap: 'Saying "Yo gusto música" or "Soy 25 años".',
    },
  ],
  A2: [
    {
      slug: 'por-vs-para',
      title: 'Por vs. Para',
      summary: 'Choose accurately between cause/exchange/duration and goal/recipient.',
      keyRule: 'Por looks back (cause, price, thanks, duration); para points forward (goal, recipient, deadline).',
      commonTrap: 'Using "para" after gracias or writing redundant "buscar para".',
    },
    {
      slug: 'preterite-indefinido',
      title: 'Preterite Completed Past & Core Irregulars',
      summary: 'Recount completed past actions clearly on a timeline.',
      keyRule: 'Master high-frequency irregular stems (fui, tuve, hice, estuve, dije) without accent marks.',
      commonTrap: 'Adding imperfect endings onto completed one-time actions.',
    },
    {
      slug: 'object-pronouns-se-lo',
      title: 'Direct/Indirect Pronouns & "se lo"',
      summary: 'Replace repeated nouns cleanly and avoid "le lo".',
      keyRule: 'Place pronouns before conjugated verbs; change le/les to "se" before lo/la/los/las.',
      commonTrap: 'Saying "Le lo di" instead of "Se lo di".',
    },
  ],
  B1: [
    {
      slug: 'preterite-vs-imperfect',
      title: 'Preterite vs. Imperfect Narrative Aspect',
      summary: 'Combine background descriptions with interrupting actions.',
      keyRule: 'Imperfect paints ongoing scenery/habits; Preterite snaps completed events onto the timeline.',
      commonTrap: 'Mixing aspect inside background weather/age/ongoing clauses.',
    },
    {
      slug: 'present-subjunctive-weirdo',
      title: 'Present Subjunctive Basics (WEIRDO)',
      summary: 'Express wishes, emotions, recommendations, and doubt accurately.',
      keyRule: 'Use subjunctive after quiero que / espero que / dudo que when the subject changes.',
      commonTrap: 'Using indicative after "Quiero que..." ("Quiero que vienes" -> "vengas").',
    },
    {
      slug: 'imperative-commands',
      title: 'Affirmative & Negative Commands',
      summary: 'Give directions, recipes, and polite instructions naturally.',
      keyRule: 'Negative tú/Ud./Uds. commands use subjunctive forms and place pronouns before the verb.',
      commonTrap: 'Attaching pronouns to negative commands ("¡No dime!" -> "¡No me digas!").',
    },
  ],
  B2: [
    {
      slug: 'imperfect-subjunctive-si',
      title: 'Imperfect Subjunctive & Si Hypotheticals',
      summary: 'Discuss unlikely/imaginary scenarios and polite wishes.',
      keyRule: 'Si + Imperfect Subjunctive (-ra/-se), Conditional (-ría).',
      commonTrap: 'Putting Conditional directly inside the "Si" clause.',
    },
    {
      slug: 'subjunctive-unknown-time',
      title: 'Subjunctive in Future Time & Unknown Referents',
      summary: 'Handle cuando, aunque, and buscadores with nuance.',
      keyRule: 'Cuando referring to the future ALWAYS triggers subjunctive ("Cuando llegues, llámame").',
      commonTrap: 'Using future indicative after "cuando" or missing mood shifts after "aunque".',
    },
    {
      slug: 'se-impersonal-accidental',
      title: 'Passive Se & Accidental "Se me..."',
      summary: 'Express unintentional mishaps naturally ("Se me olvidó").',
      keyRule: 'Se + indirect pronoun + verb agreeing with the dropped/forgotten object.',
      commonTrap: 'Translating "I forgot" directly when blaming circumstances is natural.',
    },
  ],
  C1: [
    {
      slug: 'verbs-of-change',
      title: 'Verbs of Change (ponerse, hacerse, volverse, quedarse)',
      summary: 'Capture emotional, voluntary, and lasting transformations precisely.',
      keyRule: 'Ponerse = sudden mood/physical state; hacerse = effort/career; volverse = deep identity shift.',
      commonTrap: 'Overusing "ser/estar" instead of specific becoming verbs.',
    },
    {
      slug: 'pluperfect-subjunctive',
      title: 'Pluperfect Subjunctive & Past Regrets',
      summary: 'Evaluate past counterfactual alternatives accurately.',
      keyRule: 'Si + hubiera + p.p., habría + p.p. for unchangeable past conditions.',
      commonTrap: 'Mismatching tense frames in complex counterfactuals.',
    },
    {
      slug: 'periphrastic-aspect',
      title: 'Verbal Periphrases (llevar + gerundio, acabar de)',
      summary: 'Express accumulated duration and recent completion natively.',
      keyRule: 'Llevar + time + gerundio tracks ongoing past-to-present duration fluently.',
      commonTrap: 'Translating English "have been doing" literally.',
    },
  ],
  C2: [
    {
      slug: 'discourse-connectors-mood',
      title: 'Nuanced Concessives & Subjunctive Pragmatics',
      summary: 'Signal subtle speaker certainty and irony effortlessly.',
      keyRule: 'Indicative vs subjunctive after aunque / quizá / a pesar de que encodes real vs hypothetical commitment.',
      commonTrap: 'Mechanically applying subjunctive triggers without pragmatic intent.',
    },
    {
      slug: 'pan-hispanic-register',
      title: 'Spain vs. Latin America Register Agility',
      summary: 'Navigate vosotros/ustedes, leísmo, and lexical choices smoothly.',
      keyRule: 'Adapt pronoun systems cleanly to the chosen regional context.',
      commonTrap: 'Inconsistent mixing of vosotros and ustedes verb endings.',
    },
    {
      slug: 'idiomatic-compression',
      title: 'Idiomatic Reduction & Nominal Style',
      summary: 'Communicate with native rhythm across formal and casual registers.',
      keyRule: 'Use natural discourse anchors (en fin, o sea, por lo visto) sparingly and aptly.',
      commonTrap: 'Verbose word-for-word English clause translation.',
    },
  ],
});

const FRENCH_UNITS = buildUnits('fr', {
  A1: [
    {
      slug: 'partitive-articles',
      title: 'Articles & Partitives (du / de la -> de)',
      summary: 'Express unspecified quantities and food orders naturally.',
      keyRule: 'Always pair nouns with an article; in ne... pas negatives, du/de la/des drop to "de".',
      commonTrap: 'Saying "Je ne veux pas du café" instead of "pas de café".',
    },
    {
      slug: 'core-irregulars-negation',
      title: 'être / avoir / aller / faire & ne... pas',
      summary: 'Build essential statements, age/hunger idioms, and negatives.',
      keyRule: 'Use avoir (not être) for age, faim, soif, peur; wrap conjugated verb in ne... pas.',
      commonTrap: 'Saying "Je suis 25 ans" instead of "J\'ai 25 ans".',
    },
    {
      slug: 'cest-vs-il-est',
      title: 'C\'est vs. Il/Elle est',
      summary: 'Introduce people, objects, and descriptions accurately.',
      keyRule: 'Use c\'est before nouns/articles ("C\'est un ami"); il/elle est before lone adjectives/jobs.',
      commonTrap: 'Saying "Il est un professeur" instead of "C\'est un professeur" or "Il est professeur".',
    },
  ],
  A2: [
    {
      slug: 'passe-compose-avoir-etre',
      title: 'Passé Composé (avoir vs. être)',
      summary: 'Describe completed past events using the proper auxiliary.',
      keyRule: 'Motion/state verbs & reflexives take être + subject gender/plural agreement.',
      commonTrap: 'Using avoir with aller/venir/partir or forgetting agreement with être.',
    },
    {
      slug: 'pronouns-y-en',
      title: 'Pronouns y and en',
      summary: 'Avoid repeating places and de-phrases in natural conversation.',
      keyRule: 'y replaces à/dans + place ("J\'y vais"); en replaces de/quantities ("J\'en veux deux").',
      commonTrap: 'Omitting "en" when keeping a number ("J\'en prends deux", not "Je prends deux").',
    },
    {
      slug: 'visiter-vs-rendre-visite',
      title: 'Direct Verbs (chercher, attendre) & visiter vs. rendre visite',
      summary: 'Eliminate English prepositions French verbs don\'t take.',
      keyRule: 'Chercher/attendre/écouter take direct objects (no pour); visit places vs rendre visite à people.',
      commonTrap: 'Saying "J\'attends pour toi" or "J\'ai visité mon ami".',
    },
  ],
  B1: [
    {
      slug: 'passe-compose-vs-imparfait',
      title: 'Passé Composé vs. Imparfait',
      summary: 'Contrast background habits/scenery with decisive past actions.',
      keyRule: 'Imparfait describes ongoing backdrop; Passé Composé advances the plot.',
      commonTrap: 'Using Passé Composé for habitual childhood states.',
    },
    {
      slug: 'subjonctif-present',
      title: 'Présent du Subjonctif Triggers',
      summary: 'Express necessity, desire, and emotion naturally.',
      keyRule: 'Use subjunctive after il faut que / je veux que / bien que when subjects differ.',
      commonTrap: 'Forgetting irregular stems (soit, ait, fasse, aille) after il faut que.',
    },
    {
      slug: 'relatives-dont-ou',
      title: 'Relative Clauses (qui / que / où / dont)',
      summary: 'Link clauses cleanly without repeating prepositional phrases.',
      keyRule: 'Use "dont" to replace "de + noun" ("Le livre dont j\'ai besoin").',
      commonTrap: 'Using "que" instead of "dont" with de-verbs like parler de / avoir besoin de.',
    },
  ],
  B2: [
    {
      slug: 'hypotheses-si-clauses',
      title: 'Hypotheticals (Si + Imparfait / Plus-que-parfait)',
      summary: 'Discuss counterfactual outcomes and nuanced possibilities.',
      keyRule: 'Never put Conditionnel directly after "si"; pair Imparfait -> Conditionnel.',
      commonTrap: 'Saying "Si j\'aurais su..." instead of "Si j\'avais su...".',
    },
    {
      slug: 'belief-subjunctive-contrast',
      title: 'Subjunctive vs. Indicative in Opinion Verbs',
      summary: 'Signal doubt accurately with negative/interrogative penser/croire.',
      keyRule: 'Positive "Je pense qu\'il est..." (Indicative) flips to Subjunctive when negated.',
      commonTrap: 'Using Subjunctive automatically after positive "Je pense que".',
    },
    {
      slug: 'double-pronouns',
      title: 'Double Pronoun Ordering & Gérondif (en + -ant)',
      summary: 'Speak fluidly without repeating nouns.',
      keyRule: 'me/te/nous/vous precede le/la/les, while le/la/les precede lui/leur ("Je le lui donne").',
      commonTrap: 'Reversing lui/le order in spontaneous speech.',
    },
  ],
  C1: [
    {
      slug: 'past-participle-agreement',
      title: 'Preceding Direct Object Agreement',
      summary: 'Apply formal written agreement cleanly after avoir.',
      keyRule: 'With avoir, past participle agrees with direct objects placed BEFORE the verb ("Les lettres que j\'ai écrites").',
      commonTrap: 'Forgetting agreement in relative "que" or clitic "les" clauses.',
    },
    {
      slug: 'nominalization-synthesis',
      title: 'Formal Nominalization & Discourse Transitions',
      summary: 'Structure analytical arguments with néamoins, toutefois, afin que.',
      keyRule: 'Distinguish concessive prepositions (+ noun) from conjunctions (+ subjunctive).',
      commonTrap: 'Using "malgré que" formally instead of "bien que + subjonctif".',
    },
    {
      slug: 'passe-simple-recognition',
      title: 'Literary Tenses & Stylistic Inversion',
      summary: 'Read classic prose effortlessly and invert questions smoothly.',
      keyRule: 'Recognize Passé Simple 3rd-person stems (-a, -it, -ut, fut) in formal writing.',
      commonTrap: 'Confusing Imparfait and Passé Simple aspect in literature.',
    },
  ],
  C2: [
    {
      slug: 'spoken-vs-formal-elision',
      title: 'Register Fluidity (Familier vs. Soutenu)',
      summary: 'Navigate conversational contractions alongside polished rhetoric.',
      keyRule: 'Adapt ne-omission, on/nous choice, and liaison frequency cleanly to audience.',
      commonTrap: 'Dropping required liaisons formally or sounding robotic casually.',
    },
    {
      slug: 'subtle-modality',
      title: 'Conditionnel Journalistique & Nuance',
      summary: 'Report unverified claims delicately without taking a stance.',
      keyRule: 'Use Conditionnel ("Il aurait dit...") to distance speaker from unconfirmed reports.',
      commonTrap: 'Overstating unconfirmed info in Indicatif.',
    },
    {
      slug: 'idiomatic-precision',
      title: 'Idioms, Litotes & Conversational Connectors',
      summary: 'Use understatement and natural turn fillers effortlessly.',
      keyRule: 'Employ natural anchors (en fait, du coup, quoi qu\'il en soit) smoothly.',
      commonTrap: 'Calquing English conversational transitions literally.',
    },
  ],
});

const ITALIAN_UNITS = buildUnits('it', {
  A1: [
    {
      slug: 'articles-gender',
      title: 'Definite Articles (il / lo / l\' / la / i / gli / le)',
      summary: 'Pick the right Italian article before s+consonant, z, and vowels.',
      keyRule: 'Masculine words starting with s+cons/z/gn/ps take lo/gli; nouns drop English-style omissions.',
      commonTrap: 'Saying "il studente" instead of "lo studente / gli studenti".',
    },
    {
      slug: 'essere-avere-piacere',
      title: 'Present Verbs, avere Idioms & piacere',
      summary: 'Express likes, age, and basic needs naturally.',
      keyRule: 'Age uses avere ("Ho 25 anni"); piacere agrees with the liked noun (piace vs piacciono).',
      commonTrap: 'Saying "Sono 25 anni" or "Mi piace i libri" (missing plural piacciono).',
    },
    {
      slug: 'in-vs-a-places',
      title: 'Prepositions a vs. in & c\'è / ci sono',
      summary: 'Talk accurately about cities, countries, and locations.',
      keyRule: 'Use "a" before cities ("Vado a Roma") and "in" before countries/regions ("in Italia").',
      commonTrap: 'Saying "Vado in Roma".',
    },
  ],
  A2: [
    {
      slug: 'passato-prossimo',
      title: 'Passato Prossimo (avere vs. essere Agreement)',
      summary: 'Recount past events with accurate gender/plural endings.',
      keyRule: 'Motion, state-change, and reflexive verbs take essere and agree participle ending (-o/-a/-i/-e).',
      commonTrap: 'Saying "Ho andato" instead of "Sono andato/a".',
    },
    {
      slug: 'preposizioni-articolate',
      title: 'Articulated Prepositions (al, del, nel, sul)',
      summary: 'Fuse prepositions smoothly with definite articles.',
      keyRule: 'Always combine di/a/da/in/su + definite article ("vado al cinema", "nel parco").',
      commonTrap: 'Leaving preposition and article split ("in il parco").',
    },
    {
      slug: 'clitics-ci-ne',
      title: 'Direct Pronouns + ci and ne',
      summary: 'Reference places and quantities cleanly without repetition.',
      keyRule: '"ci" replaces places/a-phrases; "ne" replaces "of it/them" with counts ("Ne prendo due").',
      commonTrap: 'Forgetting "ne" when specifying a number ("Prendo due" instead of "Ne prendo due").',
    },
  ],
  B1: [
    {
      slug: 'passato-vs-imperfetto',
      title: 'Passato Prossimo vs. Imperfetto',
      summary: 'Weave descriptions and completed actions smoothly.',
      keyRule: 'Imperfetto paints repeated/ongoing past states; Passato Prossimo narrates specific events.',
      commonTrap: 'Using Imperfetto for bounded one-time durations.',
    },
    {
      slug: 'congiuntivo-presente',
      title: 'Congiuntivo Presente Basics',
      summary: 'Share personal opinions and hopes with penso che / spero che.',
      keyRule: 'Opinion verbs (penso che, credo che, spero che) normally trigger Congiuntivo.',
      commonTrap: 'Using Indicativo everywhere after "Penso che...".',
    },
    {
      slug: 'double-clitics-imperative',
      title: 'Double Pronouns (glielo, me ne) & Imperatives',
      summary: 'Combine pronouns and attach them cleanly to informal commands.',
      keyRule: 'mi/ti/ci/vi become me/te/ce/ve before lo/la/ne; gli/le fuse as glie-; attach to tu imperatives (Dimmi!).',
      commonTrap: 'Saying "Mi lo dai?" instead of "Me lo dai?".',
    },
  ],
  B2: [
    {
      slug: 'periodo-ipotetico',
      title: 'Full Congiuntivo & Periodo Ipotetico',
      summary: 'Build realistic and counterfactual "if" statements accurately.',
      keyRule: 'Se + Congiuntivo Imperfetto -> Condizionale Presente ("Se avessi tempo, verrei").',
      commonTrap: 'Putting Condizionale directly inside the "se" clause.',
    },
    {
      slug: 'passive-si-passivante',
      title: 'Passive with venire & si passivante',
      summary: 'Describe rules, notices, and processes formally and casually.',
      keyRule: 'Use venire + participle for dynamic passive; "si + verb" agrees with plural subject ("Si vendono case").',
      commonTrap: 'Leaving verb singular with plural subjects in "si passivante".',
    },
    {
      slug: 'gerundio-connectors',
      title: 'Gerundio & Concessive Subordination',
      summary: 'Connect cause, condition, and concession concisely.',
      keyRule: 'Use benché / nonostante + Congiuntivo for formal concession.',
      commonTrap: 'Using Indicativo after nonostante/benché.',
    },
  ],
  C1: [
    {
      slug: 'verbi-pronominali',
      title: 'Pronominal Idiomatic Verbs (farcela, andarsene)',
      summary: 'Sound effortlessly natural with Italian clitic verb expressions.',
      keyRule: 'Keep clitic combinations fused in infinitives and correctly split in finite forms ("Ce la faccio!").',
      commonTrap: 'Misplacing "ce/la" or dropping double clitics.',
    },
    {
      slug: 'passato-remoto-literary',
      title: 'Passato Remoto Recognition & Formal Style',
      summary: 'Follow historical/literary narratives seamlessly.',
      keyRule: 'Recognize core irregular literary stems (fu, fece, disse, venne, visse).',
      commonTrap: 'Regional vs standard mismatch in spoken Passato Remoto.',
    },
    {
      slug: 'pragmatic-particles',
      title: 'Pragmatic Conversational Fillers (mica, appunto, insomma)',
      summary: 'Negate assumptions warmly and summarize ideas fluently.',
      keyRule: 'Place "mica" after conjugated verb to counter presuppositions ("Non è mica difficile!").',
      commonTrap: 'Treating "mica" as a positive word without context.',
    },
  ],
  C2: [
    {
      slug: 'concordanza-tempi',
      title: 'Sequence of Tenses in Complex Argumentation',
      summary: 'Maintain flawless mood harmony across nested clauses.',
      keyRule: 'Match main-clause past reference cleanly to Trapassato/Imperfetto Congiuntivo.',
      commonTrap: 'Drifting back into present subjunctive under past reporting verbs.',
    },
    {
      slug: 'stylistic-left-dislocation',
      title: 'Spoken Topic Fronting & Resumptive Clitics',
      summary: 'Front objects naturally ("Il caffè, lo prendo amaro") like natives.',
      keyRule: 'Echo fronted direct objects with a matching resumptive clitic (lo/la/li/le).',
      commonTrap: 'Fronting objects without the clitic echo, sounding stiff.',
    },
    {
      slug: 'idiomatic-nuance',
      title: 'Regional Awareness & Idiomatic Mastery',
      summary: 'Balance polished standard Italian with expressive idioms.',
      keyRule: 'Adjust Lei/Voi/tu formality and idiomatic color gracefully.',
      commonTrap: 'Overusing formal bureaucratic vocabulary in relaxed speech.',
    },
  ],
});

const JAPANESE_UNITS = buildUnits('ja', {
  A1: [
    {
      slug: 'wa-vs-ga-desu',
      title: 'JLPT N5: Topic は (wa) vs. Subject が (ga) & です',
      summary: 'Introduce yourself cleanly using Japanese topic-comment order.',
      keyRule: 'は sets the conversation topic ("As for X..."); が identifies new/questioned subjects or preferences.',
      commonTrap: 'Overusing あなた (anata) or substituting が/は interchangeably.',
    },
    {
      slug: 'particles-o-ni-de',
      title: 'JLPT N5: Core Action & Location Particles (を, に, で)',
      summary: 'Say where actions happen, where you go, and what you interact with.',
      keyRule: 'Use で for WHERE an action happens ("カフェで勉強します") and に for static existence or destination.',
      commonTrap: 'Using で with います/あります ("部屋で猫がいます" -> "部屋に...").',
    },
    {
      slug: 'i-na-adjectives',
      title: 'JLPT N5: い-Adjectives vs. な-Adjectives',
      summary: 'Describe objects and conjugate adjectives in polite present/past/negative.',
      keyRule: 'い-adj change ending directly (高くないです); な-adj require な before nouns (静かな店) and behaves like nouns.',
      commonTrap: 'Conjugating きれい or 好き like い-adjectives ("きれいくない" -> "きれいじゃない").',
    },
  ],
  A2: [
    {
      slug: 'te-form-requests',
      title: 'JLPT N4: て-Form (Requests, Ongoing Actions & Chaining)',
      summary: 'Ask politely, describe ongoing actions, and connect multiple verbs.',
      keyRule: 'Verb-て + ください (request), + います (ongoing), + もいいですか (permission).',
      commonTrap: 'Mis-conjugating Godan て-form sound changes (飲んで vs 食べて vs 行って).',
    },
    {
      slug: 'plain-embedded-clauses',
      title: 'JLPT N4: Plain Form & Expressing Thoughts (～と思います)',
      summary: 'State opinions, plans, and quotes naturally.',
      keyRule: 'Clauses before と思います / と言いました MUST drop -ます/-です into plain dictionary/た/ない form.',
      commonTrap: 'Keeping ます inside embedded clauses ("食べますと思います").',
    },
    {
      slug: 'potential-and-empathy',
      title: 'JLPT N4: Ability Verbs (話せます) & Giving/Receiving',
      summary: 'Talk about skills and favors warmly.',
      keyRule: 'Potential verbs mark what you can do with が, NOT を ("日本語が話せます").',
      commonTrap: 'Keeping を with potential forms or confusing あげる vs くれる.',
    },
  ],
  B1: [
    {
      slug: 'conditionals-to-ba-tara-nara',
      title: 'JLPT N3: Conditionals (と / ば / たら / なら)',
      summary: 'Pick the natural Japanese conditional for habits, hypotheses, and advice.',
      keyRule: 'と = natural consequence; たら = once/when specific; なら = responding to listener\'s topic.',
      commonTrap: 'Using と with requests or personal wishes at the end.',
    },
    {
      slug: 'relational-compounds',
      title: 'JLPT N3: Relational Compounds (にとって, について, によって)',
      summary: 'Discuss perspectives, topics, and causes smoothly.',
      keyRule: 'にとって = for [person\'s standpoint]; について = about [subject]; によって = depending on / by means of.',
      commonTrap: 'Mixing up にとって (perspective) and のために (benefit/purpose).',
    },
    {
      slug: 'passive-causative-ndesu',
      title: 'JLPT N3: ～んです Explanations, Passive & Causative',
      summary: 'Soften explanations and report indirect experiences politely.',
      keyRule: 'Use ～んです to give empathetic reasons without sounding curt or demanding.',
      commonTrap: 'Directly commanding or explaining without softening endings.',
    },
  ],
  B2: [
    {
      slug: 'keigo-sonkeigo-kenjogo',
      title: 'JLPT N2: Keigo (Respectful Sonkeigo vs. Humble Kenjōgo)',
      summary: 'Navigate workplace and formal service conversations respectfully.',
      keyRule: 'Raise the listener\'s actions (いらっしゃる) and lower your own actions (参る・伺う). Never elevate yourself!',
      commonTrap: 'Applying Sonkeigo honorifics to your own actions.',
    },
    {
      slug: 'formal-compounds',
      title: 'JLPT N2: Formal Structures (をめぐって, にもとづいて, を問わず)',
      summary: 'Discuss news, policies, and structured comparisons cleanly.',
      keyRule: 'Attach formal compound particles cleanly to base nouns in serious explanations.',
      commonTrap: 'Breaking fixed compound patterns with casual spoken particles.',
    },
    {
      slug: 'zu-ni-wa-irarenai',
      title: 'JLPT N2: Emotional & Inevitable Nuance Patterns',
      summary: 'Express irresistible feelings and formal expectations fluently.',
      keyRule: 'Verb-ずに (without doing) forms high-level nuanced compounds like ずにはいられない.',
      commonTrap: 'Confusing する irregular stem (せず) in formal negatives.',
    },
  ],
  C1: [
    {
      slug: 'literary-compound-particles',
      title: 'JLPT N1: Rhetorical Compounds (にあって, をよそに, とばかりに)',
      summary: 'Frame dramatic contrasts and formal contexts articulately.',
      keyRule: 'Attach literary frames smoothly for formal essays and high-level debates.',
      commonTrap: 'Dropping subtle emotional stance built into N1 expressions.',
    },
    {
      slug: 'abstract-modality',
      title: 'JLPT N1: Nuanced Speaker Stance & Concessives',
      summary: 'Convey subtle reservation, tendency, or inevitability.',
      keyRule: 'Contrast きらいがある (negative tendency) vs ずにはおかない (bound to happen).',
      commonTrap: 'Using negative-nuance idioms in positive compliments.',
    },
    {
      slug: 'register-compression',
      title: 'Concise Nominalization & Written-to-Spoken Bridges',
      summary: 'Condense complex reasoning clearly in discussions.',
      keyRule: 'Balance Sino-Japanese compounds cleanly without losing conversational flow.',
      commonTrap: 'Sounding like a rigid newspaper in friendly Q&A.',
    },
  ],
  C2: [
    {
      slug: 'pitch-and-yojijukugo',
      title: 'Prosody, Pitch Accent & Four-Character Idioms',
      summary: 'Speak with crisp rhythm and vivid idiomatic economy.',
      keyRule: 'Respect equal mora timing and pair Yojijukugo appropriately to context.',
      commonTrap: 'Rushing geminate pauses (っ) or long vowels.',
    },
    {
      slug: 'implicit-pragmatics',
      title: 'High-Context Politeness & Soft Refusals',
      summary: 'Decline, disagree, and negotiate harmoniously.',
      keyRule: 'Leave graceful conversational space using ちょっと... / 検討させていただきます rather than blunt いいえ.',
      commonTrap: 'Giving direct "いいえ" refusals in sensitive social situations.',
    },
    {
      slug: 'keigo-code-switching',
      title: 'Effortless Keigo ↔ Plain Register Switching',
      summary: 'Shift tone smoothly across inside/outside (Uchi/Soto) groups.',
      keyRule: 'Speak neutrally or politely about in-group colleagues when addressing outside clients.',
      commonTrap: 'Using honorifics for your own company boss when speaking to an external client.',
    },
  ],
});

const TURKISH_UNITS = buildUnits('tr', {
  A1: [
    {
      slug: 'vowel-harmony-plurals-locative',
      title: 'Vowel Harmony, Plurals & Locative/Ablative Cases',
      summary: 'Attach suffixes matching the root\'s final vowel accurately.',
      keyRule: '2-way (-ler/-lar, -de/-da) matches back/front; hard endings (f,s,t,k,ç,ş,h,p) turn d -> t (mutfakta).',
      commonTrap: 'Putting -ler/-lar after numbers ("iki elmalar" -> "iki elma") or forgetting d->t softening.',
    },
    {
      slug: 'present-continuous-iyor',
      title: 'Present Continuous (-(I)yor) & Question Particle (mi)',
      summary: 'Talk about current actions and daily routines using Turkish\'s #1 tense.',
      keyRule: 'Write mi/mı/mu/mü separately, matching 4-way harmony + person ending ("Geliyor musun?").',
      commonTrap: 'Attaching "mi" onto the verb as a single word.',
    },
    {
      slug: 'var-yok-nominal',
      title: 'Nominal "To Be" & Var / Yok Existence',
      summary: 'Describe states, possessions, and what exists around you.',
      keyRule: 'Use Var/Yok with Possessives for "to have" ("Zamanım var") instead of a standalone verb "have".',
      commonTrap: 'Translating English "have" literally or misordering focus before var/yok.',
    },
  ],
  A2: [
    {
      slug: 'accusative-vs-dative',
      title: 'Definite Accusative (-(y)I) vs. Dative (-(y)A)',
      summary: 'Distinguish specific direct objects from movement destinations.',
      keyRule: 'Use Accusative ONLY for specific/definite objects ("Kahveyi içtim"); Dative for destination ("Eve gidiyorum").',
      commonTrap: 'Saying "Evde gidiyorum" (Locative) instead of "Eve gidiyorum" (Dative), or dropping consonant softening (kitabı).',
    },
    {
      slug: 'past-di-and-future',
      title: 'Witnessed Past (-DI), Future (-(y)AcAk) & Aorist',
      summary: 'Narrate confirmed past events, future plans, and polite requests.',
      keyRule: 'Soften k -> ğ before vowel person endings ("geleceğim"); use Aorist questions for politeness ("Bakar mısınız?").',
      commonTrap: 'Dropping 4-way harmony or consonant voicing in -di/-ti.',
    },
    {
      slug: 'izafet-possessive-chains',
      title: 'Possessive Suffixes & Noun Compounds (İzafet)',
      summary: 'Combine nouns ("kahve fincanı", "evin kapısı") naturally.',
      keyRule: 'Indefinite compound marks only 2nd noun (-sI); definite Genitive-Possessive marks both (ev-in kapı-sı).',
      commonTrap: 'Inserting buffer "y" instead of "s" on 3rd-person singular possessives.',
    },
  ],
  B1: [
    {
      slug: 'evidential-mis',
      title: 'Evidential / Reported Past (-mIş) vs. Witnessed (-DI)',
      summary: 'Tell secondhand news, surprises, and stories natively.',
      keyRule: 'Use -di when you witnessed it; use -miş when you heard it or noticed evidence after the fact!',
      commonTrap: 'Using -di for hearsay or missing the emotional surprise nuance of -miş.',
    },
    {
      slug: 'ability-necessity',
      title: 'Ability (-(y)Abil / -(y)AmA) & Obligation (-mAlI)',
      summary: 'Express possibilities, impossibilities, and advice clearly.',
      keyRule: 'Negative ability drops "bil" and leaves only -(y)a/e + -ma/me ("gelemem" = cannot vs "gelmem" = won\'t).',
      commonTrap: 'Writing "gelebilmem" instead of "gelemem" for "I cannot come".',
    },
    {
      slug: 'participles-gerunds',
      title: 'Relative Participles (-An / -DIğI) & Verbal Adverbs',
      summary: 'Replace English "who/which/while/when" using sleek Turkish suffixes.',
      keyRule: 'Precede nouns directly with participles: "gelen adam" (who came), "okuduğum kitap" (that I read).',
      commonTrap: 'Building awkward English-style "ki" relative clauses where -dığı fits.',
    },
  ],
  B2: [
    {
      slug: 'nominalized-clauses',
      title: 'Action Nouns (-mA / -mAk / -DIk) Inside Cases',
      summary: 'Embed full clauses smoothly as objects of verbs like istemek/duymak.',
      keyRule: 'Match matrix verb case requirement to nominalized clause ("Gitmekten vazgeçtim", "Geldiğini biliyorum").',
      commonTrap: 'Mismatching verb case suffixes or missing k->ğ softening in -dığı.',
    },
    {
      slug: 'conditional-wishes',
      title: 'Conditional (-sA) & Counterfactual Wishes (Keşke)',
      summary: 'Explore real conditions and express past regrets fluently.',
      keyRule: 'Combine -se/-sa with -di/-miş for unreal wishes ("Keşke gelseydin!").',
      commonTrap: 'Using Present Continuous instead of Aorist in polite main clauses.',
    },
    {
      slug: 'voice-stacking',
      title: 'Passive, Reflexive, Reciprocal & Causative Voices',
      summary: 'Change who performs and receives actions via suffix stacking.',
      keyRule: 'Stack voices in strict order before tense: Root + Causative + Passive ("yaptırıldı").',
      commonTrap: 'Putting passive before causative or misapplying -t vs -dir.',
    },
  ],
  C1: [
    {
      slug: 'layered-participle-syntax',
      title: 'Multi-Layered Academic & News Clauses',
      summary: 'Understand and produce dense right-headed Turkish sentences effortlessly.',
      keyRule: 'Track Genitive subjects paired with distant Possessive participles ("arkadaşımın bana tavsiye ettiği...").',
      commonTrap: 'Losing subject-possessive link across long modifiers.',
    },
    {
      slug: 'pragmatic-particles',
      title: 'Nuanced Particles (meğer, bari, hâlbuki, adeta)',
      summary: 'Add native storytelling drama and sharp contrast.',
      keyRule: 'Pair "meğer" naturally with evidential -miş ("Meğer o da biliyormuş!").',
      commonTrap: 'Using "meğer" with plain witnessed -di where discovery fits.',
    },
    {
      slug: 'idioms-deyimler',
      title: 'Figurative Idioms (Deyimler) & Natural Collocations',
      summary: 'Move beyond literal translations into vivid everyday expression.',
      keyRule: 'Conjugate only the light verb / head in compound idioms ("gözden geçirmek", "kulak asmamak").',
      commonTrap: 'Translating English idioms literally.',
    },
  ],
  C2: [
    {
      slug: 'focus-and-inversion',
      title: 'SOV Focus Spotlight & Post-Verbal Inversion (Devrik Cümle)',
      summary: 'Control conversational emphasis smoothly like a native speaker.',
      keyRule: 'New/focused info sits right BEFORE the verb; background afterthoughts may follow the verb casually.',
      commonTrap: 'Overusing rigid textbook SOV when natural spoken focus calls for shifting.',
    },
    {
      slug: 'aspect-subtleties',
      title: 'Evidential + Compound Aspect Stacking',
      summary: 'Distinguish -iyormuş, -ecekmiş, -mişmiş subtle hearsay tones.',
      keyRule: 'Combine tense + aspect markers deliberately to signal irony, rumor, or realization.',
      commonTrap: 'Flattening aspect nuances to basic past/present.',
    },
    {
      slug: 'formal-spoken-register',
      title: 'Formal Rhetoric & Warm Hospitality Register',
      summary: 'Navigate ceremonial, workplace, and warm colloquial Turkish seamlessly.',
      keyRule: 'Deploy cultural formulas ("Kolay gelsin", "Elinize sağlık", "Estağfurullah") naturally.',
      commonTrap: 'Sounding overly stiff by answering warm formulas with dry textbook "teşekkürler".',
    },
  ],
});

const ALL_UNITS_BY_LANG: Record<LanguageCode, readonly GrammarUnit[]> = {
  en: ENGLISH_UNITS,
  de: GERMAN_UNITS,
  es: SPANISH_UNITS,
  fr: FRENCH_UNITS,
  it: ITALIAN_UNITS,
  ja: JAPANESE_UNITS,
  tr: TURKISH_UNITS,
};

export function getGrammarUnitsForCourse(
  language: LanguageCode,
  level: CefrLevel
): GrammarUnit[] {
  return ALL_UNITS_BY_LANG[language]
    .filter((u) => u.level === level)
    .sort((a, b) => a.order - b.order);
}

export function getGrammarUnitById(unitId: string): GrammarUnit | undefined {
  for (const list of Object.values(ALL_UNITS_BY_LANG)) {
    const found = list.find((u) => u.id === unitId);
    if (found) return found;
  }
  return undefined;
}

export function selectNextCurriculumUnit(
  units: readonly GrammarUnit[],
  progressList: readonly GrammarProgress[]
): GrammarUnit | null {
  if (units.length === 0) return null;
  const byUnitId = new Map(progressList.map((p) => [p.unitId, p]));

  const inProgress = units.find(
    (u) => byUnitId.get(u.id)?.status === 'in_progress'
  );
  if (inProgress) return inProgress;

  const notStarted = units.find((u) => {
    const status = byUnitId.get(u.id)?.status;
    return !status || status === 'not_started';
  });
  if (notStarted) return notStarted;

  const deferred = units.find(
    (u) => byUnitId.get(u.id)?.status === 'deferred'
  );
  if (deferred) return deferred;

  return units[units.length - 1];
}

export function summarizeLevelProgress(
  units: readonly GrammarUnit[],
  progressList: readonly GrammarProgress[]
): {
  masteredCount: number;
  inProgressCount: number;
  deferredCount: number;
  totalCount: number;
  readyForNextLevel: boolean;
} {
  const byUnitId = new Map(progressList.map((p) => [p.unitId, p]));
  let masteredCount = 0;
  let inProgressCount = 0;
  let deferredCount = 0;

  for (const u of units) {
    const status = byUnitId.get(u.id)?.status;
    if (status === 'mastered') masteredCount += 1;
    else if (status === 'in_progress') inProgressCount += 1;
    else if (status === 'deferred') deferredCount += 1;
  }

  const totalCount = units.length;
  const readyForNextLevel = totalCount > 0 && masteredCount === totalCount;

  return {
    masteredCount,
    inProgressCount,
    deferredCount,
    totalCount,
    readyForNextLevel,
  };
}
