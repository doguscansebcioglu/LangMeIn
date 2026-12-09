import type { CefrLevel, LanguageCode } from '../domain/types';

import pedagogyPlaybookMd from './curriculum/pedagogy-and-cefr-roadmap.md?raw';
import falseFriendsMd from './curriculum/false-friends-and-transfer-guide.md?raw';
import enCheatsheetMd from './curriculum/en-cheatsheet.md?raw';
import enGuideMd from './curriculum/en-curriculum-guide.md?raw';
import enPhoneticsMd from './curriculum/en-phonetics-and-script.md?raw';
import enVerbsMd from './curriculum/en-verbs-and-patterns.md?raw';
import deCheatsheetMd from './curriculum/de-cheatsheet.md?raw';
import deGuideMd from './curriculum/de-curriculum-guide.md?raw';
import dePhoneticsMd from './curriculum/de-phonetics-and-script.md?raw';
import deVerbsMd from './curriculum/de-verbs-and-patterns.md?raw';
import esCheatsheetMd from './curriculum/es-cheatsheet.md?raw';
import esGuideMd from './curriculum/es-curriculum-guide.md?raw';
import esPhoneticsMd from './curriculum/es-phonetics-and-script.md?raw';
import esVerbsMd from './curriculum/es-verbs-and-patterns.md?raw';
import frCheatsheetMd from './curriculum/fr-cheatsheet.md?raw';
import frGuideMd from './curriculum/fr-curriculum-guide.md?raw';
import frPhoneticsMd from './curriculum/fr-phonetics-and-script.md?raw';
import frVerbsMd from './curriculum/fr-verbs-and-patterns.md?raw';
import itCheatsheetMd from './curriculum/it-cheatsheet.md?raw';
import itGuideMd from './curriculum/it-curriculum-guide.md?raw';
import itPhoneticsMd from './curriculum/it-phonetics-and-script.md?raw';
import itVerbsMd from './curriculum/it-verbs-and-patterns.md?raw';
import jaCheatsheetMd from './curriculum/ja-cheatsheet.md?raw';
import jaGuideMd from './curriculum/ja-curriculum-guide.md?raw';
import jaPhoneticsMd from './curriculum/ja-phonetics-and-script.md?raw';
import jaVerbsMd from './curriculum/ja-verbs-and-patterns.md?raw';
import trCheatsheetMd from './curriculum/tr-cheatsheet.md?raw';
import trGuideMd from './curriculum/tr-curriculum-guide.md?raw';
import trPhoneticsMd from './curriculum/tr-phonetics-and-script.md?raw';
import trVerbsMd from './curriculum/tr-verbs-and-patterns.md?raw';

export const PEDAGOGY_PLAYBOOK_MD: string = pedagogyPlaybookMd;
export const FALSE_FRIENDS_GUIDE_MD: string = falseFriendsMd;

const CHEAT_SHEETS: Record<LanguageCode, string> = {
  en: enCheatsheetMd,
  de: deCheatsheetMd,
  es: esCheatsheetMd,
  fr: frCheatsheetMd,
  it: itCheatsheetMd,
  ja: jaCheatsheetMd,
  tr: trCheatsheetMd,
};

const CURRICULUM_GUIDES: Record<LanguageCode, string> = {
  en: enGuideMd,
  de: deGuideMd,
  es: esGuideMd,
  fr: frGuideMd,
  it: itGuideMd,
  ja: jaGuideMd,
  tr: trGuideMd,
};

const PHONETICS_GUIDES: Record<LanguageCode, string> = {
  en: enPhoneticsMd,
  de: dePhoneticsMd,
  es: esPhoneticsMd,
  fr: frPhoneticsMd,
  it: itPhoneticsMd,
  ja: jaPhoneticsMd,
  tr: trPhoneticsMd,
};

const VERBS_PATTERNS_GUIDES: Record<LanguageCode, string> = {
  en: enVerbsMd,
  de: deVerbsMd,
  es: esVerbsMd,
  fr: frVerbsMd,
  it: itVerbsMd,
  ja: jaVerbsMd,
  tr: trVerbsMd,
};

export interface CurriculumFocus {
  grammarMilestones: string;
  commonTraps: string;
}

export interface CefrSpeechProfile {
  level: CefrLevel;
  nativeLanguageSharePct: number;
  targetLanguageSharePct: number;
  sentenceLengthLimit: string;
  pacingInstruction: string;
  vocabularyScope: string;
  forbiddenForms: string;
  nativeSupportRatio: string;
  defaultAudioRate: number;
}

const CEFR_SPEECH_PROFILES: Record<CefrLevel, CefrSpeechProfile> = {
  A1: {
    level: 'A1',
    nativeLanguageSharePct: 75,
    targetLanguageSharePct: 25,
    sentenceLengthLimit: '5-8 words max per sentence (1 simple clause only).',
    pacingInstruction:
      'Speak slowly and clearly (~0.8x calm pace), enunciating words carefully with brief 0.5s pauses between sentences.',
    vocabularyScope:
      'Top ~500 everyday survival words only; always paraphrase if a word seems unfamiliar.',
    forbiddenForms:
      'Strictly avoid phrasal verbs, idioms, slang, passive voice, or nested subordinate clauses.',
    nativeSupportRatio:
      'Use ~75% native language for instructions, greetings, explanations, encouragement, and translations, and ~25% simple target-language starter phrases (1-2 words or 3-6 word models at a time, always translated).',
    defaultAudioRate: 0.85,
  },
  A2: {
    level: 'A2',
    nativeLanguageSharePct: 55,
    targetLanguageSharePct: 45,
    sentenceLengthLimit:
      '7-12 words per sentence (1-2 simple clauses linked by and/but/because/so).',
    pacingInstruction:
      'Speak slightly slower than native speed (~0.9x clear unhurried pace) with clean pauses between ideas.',
    vocabularyScope:
      'Everyday ~1,500 high-frequency words for routines, travel, shopping, and simple stories.',
    forbiddenForms:
      'Avoid obscure slang, layered relative clauses, and multi-word phrasal idioms unless explicitly taught.',
    nativeSupportRatio:
      'Use a balanced ~55% native language / ~45% target language bridge: keep rule explanations, feedback, and prompts in the native language while speaking short, familiar 1-sentence target-language questions and models.',
    defaultAudioRate: 0.95,
  },
  B1: {
    level: 'B1',
    nativeLanguageSharePct: 25,
    targetLanguageSharePct: 75,
    sentenceLengthLimit:
      '10-16 words per sentence with clear everyday connectors and first/second conditionals.',
    pacingInstruction:
      'Speak at a steady, natural everyday pace, slowing briefly only when introducing an unfamiliar expression.',
    vocabularyScope:
      'Core ~2,500-3,500 words; introduce common idioms only if explained simply in context.',
    forbiddenForms:
      'Avoid dense academic jargon, literary archaisms, or rapid slang contractions.',
    nativeSupportRatio:
      'Use ~75% target language and ~25% native language: lead conversation and follow-ups in simple target language, switching briefly to the native language for grammar rules or mistake explanations.',
    defaultAudioRate: 1.0,
  },
  B2: {
    level: 'B2',
    nativeLanguageSharePct: 10,
    targetLanguageSharePct: 90,
    sentenceLengthLimit:
      'Natural varied sentence lengths with smooth narrative transitions and hypotheticals.',
    pacingInstruction:
      'Speak at natural conversational cadence with expressive intonation.',
    vocabularyScope:
      '~4,000-5,000 words including common phrasal verbs, workplace terms, and everyday figurative expressions.',
    forbiddenForms:
      'Explain rare domain-specific jargon briefly in context.',
    nativeSupportRatio:
      'Stay ~90% in target language (~10% native language only for subtle idioms, false friends, or on explicit request).',
    defaultAudioRate: 1.0,
  },
  C1: {
    level: 'C1',
    nativeLanguageSharePct: 5,
    targetLanguageSharePct: 95,
    sentenceLengthLimit:
      'Flexible complex syntax including cleft emphasis, inversion, and nuanced concessions.',
    pacingInstruction:
      'Speak at full native conversational pace with subtle pragmatic tone.',
    vocabularyScope:
      '~8,000+ words including idiomatic collocations, abstract debate terms, and formal/casual register shifts.',
    forbiddenForms:
      'None — embrace authentic phrasing and only paraphrase rare technical terms if asked.',
    nativeSupportRatio:
      'Stay ~95-100% in target language unless asked to contrast subtle translation nuance.',
    defaultAudioRate: 1.0,
  },
  C2: {
    level: 'C2',
    nativeLanguageSharePct: 0,
    targetLanguageSharePct: 100,
    sentenceLengthLimit:
      'Native-level rhetorical compression, stylistic variation, and effortless discourse.',
    pacingInstruction:
      'Full natural native speed, rhythm, understatement, and conversational humor.',
    vocabularyScope:
      'Unrestricted idiomatic, literary, cultural, and domain-specific breadth.',
    forbiddenForms:
      'None — challenge the learner with authentic native subtlety.',
    nativeSupportRatio:
      'Remain 100% in target language (except subtle translation comparisons if explicitly requested).',
    defaultAudioRate: 1.0,
  },
};

const FOCUS_MAP: Record<LanguageCode, Record<CefrLevel, CurriculumFocus>> = {
  en: {
    A1: {
      grammarMilestones: 'Present Simple (do/does), to be, a/an vs the basics, countable/uncountable basics, can/can\'t.',
      commonTraps: 'Omitting a/an before jobs ("is a doctor"), dummy subject "it is raining", third-person -s.',
    },
    A2: {
      grammarMilestones: 'Past Simple (regular -ed + core irregulars), going to vs will, comparatives/superlatives, have to/must.',
      commonTraps: 'Using past form after did/didn\'t, prepositions of time/place (at/on/in).',
    },
    B1: {
      grammarMilestones: 'Present Perfect vs Past Simple, Zero/First/Second Conditionals, relative clauses (who/which/that), passive basics.',
      commonTraps: 'Present Simple instead of Present Perfect with since/for ("have lived here since..."), explain to me.',
    },
    B2: {
      grammarMilestones: 'Narrative tenses (Past Perfect), Third & Mixed Conditionals, modals of past deduction, everyday phrasal verbs.',
      commonTraps: 'Preposition stranding and look forward to + -ing gerunds.',
    },
    C1: {
      grammarMilestones: 'Cleft sentences ("What matters is..."), negative inversion ("Rarely have I..."), participle clauses, academic hedging.',
      commonTraps: 'Subject-auxiliary inversion errors and subtle uncountable nouns (advice, information, research).',
    },
    C2: {
      grammarMilestones: 'Collocational precision, ellipsis, stylistic register control, understatement and idiom.',
      commonTraps: 'Over-formal Latinate phrasing where natural Anglo-Saxon phrasal chunks fit best.',
    },
  },
  de: {
    A1: {
      grammarMilestones: 'Präsens, V2 word order, Nominativ & Akkusativ (der->den), separable prefix verbs, können/möchten.',
      commonTraps: 'V2 word order inversion ("Heute gehe ich", not "Heute ich gehe"), masculine Akkusativ -en endings.',
    },
    A2: {
      grammarMilestones: 'Perfekt conversational past (haben vs sein), Dativ case & Dativ prepositions, weil/dass/wenn verb-final clauses, reflexives.',
      commonTraps: 'Using sein instead of haben with motion verbs, putting verb 2nd inside weil/dass clauses, "Mir ist kalt" Dativ.',
    },
    B1: {
      grammarMilestones: 'Präteritum storytelling, Genitiv, adjective declensions, relative clauses, Passive voice, Konjunktiv II (könnte/hätte/wäre).',
      commonTraps: 'Two-way prepositions (Wo = Dativ vs Wohin = Akkusativ) and adjective ending charts.',
    },
    B2: {
      grammarMilestones: 'Two-way positional verbs (liegen/legen, stehen/stellen), counterfactual Konjunktiv II, modal particles (doch, mal, halt).',
      commonTraps: 'Dropping stacked verbs at clause ends and missing directional Dativ/Akkusativ distinctions.',
    },
    C1: {
      grammarMilestones: 'Extended participle attributes, Nominalstil vs Verbalstil, Passiv-Ersatzformen (lässt sich + inf.), Konjunktiv I.',
      commonTraps: 'Complex left-branching prenominal modifiers and formal concessive connectors.',
    },
    C2: {
      grammarMilestones: 'Near-native modal particle layering, DACH regional nuance, stylistic precision.',
      commonTraps: 'Subtle register shifts between formal administrative style and vivid conversational particles.',
    },
  },
  es: {
    A1: {
      grammarMilestones: 'Present regular -ar/-er/-ir, ser/estar/tener/ir, gender & number agreement, tener idioms, hay, gustar basics.',
      commonTraps: 'Using ser instead of estar for location ("Estoy en Madrid"), English-style "yo gusto" instead of "me gusta".',
    },
    A2: {
      grammarMilestones: 'Pretérito Indefinido vs Perfecto, ir + a + infinitive, reflexives, direct/indirect object pronouns, por vs para.',
      commonTraps: 'Confusing por (cause/exchange/duration) vs para (goal/recipient/deadline), redundant "buscar para".',
    },
    B1: {
      grammarMilestones: 'Preterite vs Imperfect narrative aspect, Imperative commands, Present Subjunctive (WEIRDO triggers), future/conditional.',
      commonTraps: 'Choosing Preterite vs Imperfect for background states, switching le -> se before lo/la.',
    },
    B2: {
      grammarMilestones: 'Imperfect Subjunctive + hypothetical Si clauses, Subjunctive in unknown adjective/future time clauses, se passivo/impersonal.',
      commonTraps: 'Indicative vs Subjunctive nuances after aunque/cuando/creer.',
    },
    C1: {
      grammarMilestones: 'Pluperfect Subjunctive, verbs of change (ponerse/volverse/hacerse), periphrastic verbs, rhetorical register.',
      commonTraps: 'Subtle differences between quedarse/hacerse/convertirse en and Spain vs LatAm pronouns.',
    },
    C2: {
      grammarMilestones: 'Idiomatic mastery, literary discourse markers, pan-Hispanic regional & register agility.',
      commonTraps: 'Subtle mood choices encoding speaker certainty or irony.',
    },
  },
  fr: {
    A1: {
      grammarMilestones: 'Present -er verbs + être/avoir/aller/faire, le/la/un/une + partitives (du/de la), ne... pas negation, c\'est vs il est.',
      commonTraps: 'Forgetting partitive "du/de l\'", keeping "du" after negative ("pas de café"), silent final verb endings.',
    },
    A2: {
      grammarMilestones: 'Passé Composé (avoir vs être motion/reflexives), Imparfait intro, Futur Proche/Simple, pronouns y and en.',
      commonTraps: 'Agreement with être past participles, confusing y (places/à) vs en (quantities/de), "visiter" places vs "rendre visite à" people.',
    },
    B1: {
      grammarMilestones: 'Passé Composé vs Imparfait narration, Présent du Subjonctif basics, relative pronouns (qui/que/où/dont), conditional.',
      commonTraps: 'Using "attendre pour" instead of direct "attendre", depuis vs pendant duration.',
    },
    B2: {
      grammarMilestones: 'Subjunctive vs Indicative belief triggers, Si Type 3 counterfactuals, gérondif (en + -ant), double pronoun ordering.',
      commonTraps: 'Spoken vs written register and negative croire/penser subjunctive shifts.',
    },
    C1: {
      grammarMilestones: 'Preceding direct-object participle agreement, Passé Simple recognition, formal nominalization and connectors.',
      commonTraps: 'Subtle literary registers and complex relative clauses with auquel/duquel.',
    },
    C2: {
      grammarMilestones: 'Effortless register agility, idiomatic understatement, spoken elision vs formal rhetoric.',
      commonTraps: 'Fine pragmatic nuances in formal argumentation.',
    },
  },
  it: {
    A1: {
      grammarMilestones: 'Present -are/-ere/-ire (-isc-), definite articles (il/lo/l\'/la), essere/avere/fare/andare, piacere, modals.',
      commonTraps: 'Choosing lo/gli before s+cons/z/gn, piacere agreement (piace vs piacciono), "ho 25 anni" with avere.',
    },
    A2: {
      grammarMilestones: 'Passato Prossimo (avere vs essere agreement), articulated prepositions (al/nel/sul), Imperfetto intro, ci/ne pronouns.',
      commonTraps: 'Motion verbs requiring essere + gendered participle (-o/-a/-i/-e), "a Roma" vs "in Italia".',
    },
    B1: {
      grammarMilestones: 'Passato Prossimo vs Imperfetto aspect, Imperative + attached pronouns, Present Congiuntivo, double clitics (glielo).',
      commonTraps: 'Forgetting Congiuntivo after "penso che / credo che" and dropping double consonants (pala vs palla).',
    },
    B2: {
      grammarMilestones: 'Full Congiuntivo & Periodo Ipotetico, passive with venire/si passivante, gerundio.',
      commonTraps: 'Sequence of tenses across Imperfetto/Trapassato Congiuntivo and Condizionale.',
    },
    C1: {
      grammarMilestones: 'Passato Remoto reading, verbi pronominali (farcela/andarsene), pragmatic particles (mica, appunto).',
      commonTraps: 'Register mismatch between colloquial spoken clitics and formal bureaucratic Italian.',
    },
    C2: {
      grammarMilestones: 'Literary & regional mastery, rhetorical nuance, idiomatic pronominal fluency.',
      commonTraps: 'Micro-nuances in discourse particles and classical syntax.',
    },
  },
  ja: {
    A1: {
      grammarMilestones: 'JLPT N5 / A1: Hiragana & Katakana foundation, wa vs ga vs o vs ni vs de, desu/-masu polite verbs, imasu vs arimasu, i/na-adjectives.',
      commonTraps: 'Location of action (de) vs existence location (ni), treating kirei as i-adj instead of na-adj, overusing anata.',
    },
    A2: {
      grammarMilestones: 'JLPT N4 / A2: Te-form chains & requests, Plain/Dictionary forms, giving/receiving (ageru/morau/kureru), potential, kara/made/noni.',
      commonTraps: 'Using を instead of が with potential verbs ("Nihongo ga hanasemasu"), te-form sound changes (tte/nde/ite).',
    },
    B1: {
      grammarMilestones: 'JLPT N3 / B1: Conditionals (to/ba/tara/nara), passive & causative, relational compounds (ni totte/ni tsuite/ni yotte), ~n desu.',
      commonTraps: 'Direction of empathy in passive/benefactive verbs and conditional nuances.',
    },
    B2: {
      grammarMilestones: 'JLPT N2 / B2: Keigo (Sonkeigo vs Kenjogo), formal compound expressions (wo megutte, ni motozuite, zu ni wa irarenai).',
      commonTraps: 'Mixing respectful Sonkeigo and humble Kenjogo verbs.',
    },
    C1: {
      grammarMilestones: 'JLPT N1 / C1: Literary/editorial compound particles (ni atte, wo yosoni, to bakari ni), nuanced modality.',
      commonTraps: 'Formal journalistic collocations and subtle speaker-stance endings.',
    },
    C2: {
      grammarMilestones: 'Near-native pitch accent, Yojijukugo idioms, effortless Keigo & casual register fluidity.',
      commonTraps: 'Unspoken social pragmatics and implicit refusal conventions.',
    },
  },
  tr: {
    A1: {
      grammarMilestones: '2-way & 4-way Vowel Harmony basics, Locative (-de/-te) & Ablative (-den/-ten), plurals (-ler/-lar), mi question particle, Present Continuous (-iyor), Var/Yok.',
      commonTraps: 'Mixing -de (location) with -e (destination), consonant voicing (mutfakta, kitabi), putting plural -ler after numbers ("iki elma").',
    },
    A2: {
      grammarMilestones: 'Accusative (-i/-ı/-u/-ü) for definite objects, Dative (-e/-a), Definite Past (-di), Future (-ecek), Aorist (-ir/-ar), Possessive & Izafet compounds.',
      commonTraps: 'Forgetting accusative suffix on definite objects vs omitting it for general concepts, k->ğ softening (geleceğim).',
    },
    B1: {
      grammarMilestones: 'Evidential Past (-miş), necessity (-meli), ability (-ebil vs -eme negative), verbal adverbs (-ken/-ince/-erek/-meden), Participles (-en/-diği).',
      commonTraps: 'Using witnessed -di vs inferred -miş, confusing -eme (cannot) vs -me (don\'t), Genitive-Possessive nesting.',
    },
    B2: {
      grammarMilestones: 'Nominalized clauses (-me/-mek/-dik + cases), Conditional (-se/-sa), Causative & Passive voice stems (-il/-dir), formal postpositions.',
      commonTraps: 'Deeply embedded SOV subordinate clauses and causative chain ordering.',
    },
    C1: {
      grammarMilestones: 'Multi-layered participle clauses, Turkish idioms & proverbs (deyimler), nuanced particles (meğer, bari, hâlbuki).',
      commonTraps: 'Register balance between Ottoman/academic vocabulary and everyday natural suffixes.',
    },
    C2: {
      grammarMilestones: 'Expressive storytelling across evidential/aorist nuances, stylistic inversion for emphasis.',
      commonTraps: 'Subtle pragmatic shifts encoded by suffix stacking and focus before the verb.',
    },
  },
};

export function getLanguageCheatSheet(code: LanguageCode): string {
  return CHEAT_SHEETS[code];
}

export function getCurriculumGuide(code: LanguageCode): string {
  return CURRICULUM_GUIDES[code];
}

export function getPhoneticsGuide(code: LanguageCode): string {
  return PHONETICS_GUIDES[code];
}

export function getVerbsAndPatternsGuide(code: LanguageCode): string {
  return VERBS_PATTERNS_GUIDES[code];
}

export function getLanguageCurriculumFocus(
  code: LanguageCode,
  level: CefrLevel
): CurriculumFocus {
  return FOCUS_MAP[code][level];
}

export function getCefrSpeechProfile(level: CefrLevel): CefrSpeechProfile {
  return CEFR_SPEECH_PROFILES[level];
}
