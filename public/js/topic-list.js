// The list of known courses and topics, used to fix spelling and capitals when
// students type a topic (see topic-check.js). Not every real topic is here:
// a topic that isn't on the list is still allowed, just tidied up.
//
// Each line: "Correct Name|nickname|nickname". Nicknames are what students might
// type instead ("bio", "apush"). Capitals and punctuation in nicknames don't matter.
// To add a topic, add a line. Keep names 40 characters or less.
export const TOPIC_LINES = `
Math
Arithmetic|basic math
Fractions
Decimals
Percentages|percents|percent
Ratios and Proportions|ratios|proportions
Integers
Order of Operations|pemdas|bodmas
Pre-Algebra|prealgebra|pre alg
Algebra|alg
Algebra I|algebra 1|alg 1|alg i|algebra one
Algebra II|algebra 2|alg 2|alg ii|algebra two
Honors Algebra II|algebra 2 honors|honors algebra 2
Geometry|geo
Honors Geometry|geometry honors
Trigonometry|trig
Precalculus|pre calculus|precalc|pre calc
Honors Precalculus|precalc honors|honors precalc
Calculus|calc
Calculus I|calc 1|calc i|calculus 1
Calculus II|calc 2|calc ii|calculus 2
Calculus III|calc 3|calc iii|calculus 3|multivariable calculus|multivariable calc|multivar
AP Calculus AB|calc ab|calculus ab|ap calc ab
AP Calculus BC|calc bc|calculus bc|ap calc bc
AP Precalculus|ap precalc|ap pre calc
AP Statistics|ap stats|ap stat
Statistics|stats|stat
Probability
Linear Algebra|lin alg
Differential Equations|diff eq|diffeq|odes|ode
Discrete Math|discrete mathematics|discrete
Number Theory
Real Analysis|analysis
Abstract Algebra
Business Calculus|business calc
College Algebra
Math Analysis
Integrated Math I|integrated math 1|math 1
Integrated Math II|integrated math 2|math 2
Integrated Math III|integrated math 3|math 3
IB Math AA|ib math analysis|ib math aa
IB Math AI|ib math applications|ib math ai
Factoring|factorising|factorizing
Quadratics|quadratic equations|quadratic
Quadratic Formula
Completing the Square
Linear Equations|linear equation
Systems of Equations|system of equations
Inequalities
Functions
Graphing
Slope|slope intercept form
Exponents|exponent
Logarithms|logs|log
Polynomials|polynomial
Rational Expressions
Radicals|square roots
Complex Numbers|imaginary numbers
Matrices|matrix
Vectors|vector
Sequences and Series|sequences|series
Limits
Derivatives|derivative|differentiation
Integrals|integral|integration
Related Rates
Proofs|geometry proofs
Triangles
Circles
Area and Volume|area|volume
Pythagorean Theorem|pythagoras
Unit Circle
Word Problems
Mental Math
Science
Biology|bio
Honors Biology|bio honors|honors bio|biology honors
AP Biology|ap bio
IB Biology|ib bio
Chemistry|chem
Honors Chemistry|chem honors|honors chem|chemistry honors
AP Chemistry|ap chem
IB Chemistry|ib chem
Organic Chemistry|orgo|o chem|ochem|organic chem
Biochemistry|biochem
Physics|phys
Honors Physics|physics honors
AP Physics 1|ap physics i|ap phys 1|ap physics one
AP Physics 2|ap physics ii|ap phys 2|ap physics two
AP Physics C: Mechanics|ap physics c mechanics|ap physics c mech|physics c mechanics
AP Physics C: E&M|ap physics c em|ap physics c electricity and magnetism|physics c em|physics c e&m|ap physics c e&m
IB Physics
Physical Science
Earth Science
Environmental Science|enviro|env sci|environmental
AP Environmental Science|apes|ap enviro|ap environmental
Anatomy and Physiology|anatomy|physiology|a and p|anatomy physiology
Astronomy
Geology
Ecology
Genetics
Microbiology|micro bio
Zoology
Botany
Forensic Science|forensics
Marine Biology|marine bio
Neuroscience|neuro
Life Science
Integrated Science
Cells|cell biology|cell
Mitosis
Meiosis
Photosynthesis
Cellular Respiration
DNA and RNA|dna|rna
Evolution|natural selection
Protein Synthesis
Punnett Squares|punnett square
The Periodic Table|periodic table
Stoichiometry|stoich
Chemical Bonding|bonding
Chemical Reactions|balancing equations|balancing chemical equations
Acids and Bases|acids|bases
Gas Laws
Moles|mole|mole conversions
Thermodynamics|thermo
Kinematics
Newton's Laws|newtons laws|newtons law|newton's law
Forces and Motion|forces|motion
Energy
Momentum
Electricity and Magnetism|electricity|magnetism|e and m
Circuits|circuit
Waves
Optics
English
English I|english 1|english 9|9th grade english
English II|english 2|english 10|10th grade english
English III|english 3|english 11|11th grade english
English IV|english 4|english 12|12th grade english
Honors English|english honors
AP English Language|ap lang|ap english lang|ap language|ap english language and composition
AP English Literature|ap lit|ap english lit|ap literature|ap english literature and composition
IB English
ELA|english language arts|language arts
Reading
Writing
Reading and Writing|reading writing
Essay Writing|essays|essay
Creative Writing
Grammar
Vocabulary|vocab
Spelling
Literature|lit
Poetry
Shakespeare
Rhetorical Analysis|rhetoric
Argumentative Essays|argumentative writing|argumentative essay
Research Papers|research paper
Public Speaking|speech
Debate
Journalism
Composition|english composition|comp
History
World History|world hist
AP World History|apwh|ap world|ap whap|whap|ap world history modern
US History|american history|us hist|united states history|ush
AP US History|apush|ap us hist|ap united states history|ap american history
European History|euro history|euro
AP European History|ap euro|ap european
Texas History|texas hist
State History
World Geography|geography|world geo
AP Human Geography|aphg|ap human geo|human geo|human geography|aphug|ap human
Government|govt|gov
AP Government|ap gov|ap govt|ap us government|ap us gov|ap government and politics
Comparative Government|ap comparative government|ap comp gov
Economics|econ
AP Macroeconomics|ap macro|macroeconomics|macro|macro econ
AP Microeconomics|ap micro|microeconomics|micro|micro econ
Civics
Psychology|psych
AP Psychology|ap psych
Sociology
Anthropology
Philosophy
Ethics
Law|criminal law
Ancient History|ancient civilizations
World War I|wwi|ww1|world war 1|first world war
World War II|wwii|ww2|world war 2|second world war
The Civil War|civil war|american civil war
The Cold War|cold war
The American Revolution|american revolution|revolutionary war
The Constitution|constitution|us constitution
The Holocaust|holocaust
The Renaissance|renaissance
The Industrial Revolution|industrial revolution
Current Events
Personal Finance|finance
Accounting
Business
Marketing
Entrepreneurship
Spanish|espanol
Spanish I|spanish 1|spanish one
Spanish II|spanish 2|spanish two
Spanish III|spanish 3|spanish three
Spanish IV|spanish 4|spanish four
AP Spanish Language|ap spanish|ap spanish lang
AP Spanish Literature|ap spanish lit
French|francais
French I|french 1|french one
French II|french 2|french two
French III|french 3|french three
French IV|french 4|french four
AP French|ap french language
German|deutsch
German I|german 1
German II|german 2
German III|german 3
AP German
Chinese|mandarin|mandarin chinese
Chinese I|chinese 1|mandarin 1
Chinese II|chinese 2|mandarin 2
AP Chinese
Japanese
Japanese I|japanese 1
Japanese II|japanese 2
AP Japanese
Korean
Italian
AP Italian
Latin
Latin I|latin 1
Latin II|latin 2
AP Latin
Arabic
Russian
Portuguese
Hindi
Vietnamese
Hebrew
Greek
ASL|american sign language|sign language
ESL|english as a second language|ell|esol
Computer Science|cs|comp sci|compsci
AP Computer Science A|ap csa|ap cs a|csa|ap comp sci a|ap computer science
AP Computer Science Principles|ap csp|ap cs p|csp|ap comp sci principles
Programming|coding|code
Python|python programming
Java
JavaScript|js
TypeScript|ts
HTML and CSS|html|css|html css
C++|cpp|c plus plus
C#|c sharp|csharp
C Programming|c language
SQL|databases|database
Web Development|web dev|web design
App Development|app dev|mobile apps
Data Structures|data structures and algorithms|dsa
Algorithms
Machine Learning|ml
Artificial Intelligence|ai
Data Science
Cybersecurity|cyber security|cyber
Robotics
Engineering
Computer Engineering
Electrical Engineering
Mechanical Engineering
Excel|microsoft excel|spreadsheets
Video Editing
Graphic Design
Digital Media
Art|visual art
Drawing
Painting
Photography
Art History
AP Art History|ap art hist
AP Studio Art|ap art|ap drawing|ap 2d art|ap 3d art
Ceramics|pottery
Sculpture
Music
Music Theory
AP Music Theory|ap music
Piano
Guitar
Violin
Singing|voice|choir
Band
Orchestra
Theater|theatre|drama|acting
Dance
Health|health class
Nutrition
Physical Education|pe|gym
Study Skills|studying|how to study
Note-Taking|note taking|notes
Time Management
Test Prep|test preparation
SAT|sat prep
ACT|act prep
PSAT|psat prep|nmsqt|psat nmsqt
STAAR|staar test|staar prep
TSI|tsia|tsi assessment
AP Exams|ap exam|ap exam prep
College Essays|college essay|college application essay|common app essay
College Applications|college apps
MCAT
LSAT
GRE
GMAT
Nursing
Pre-Med|premed
Medical Terminology
Biomedical Science|biomed
Kinesiology
Pharmacology
Statics
Dynamics
Circuits Analysis
Agriculture|ag science|ag
Culinary Arts|cooking|culinary
Auto Tech|automotive|auto mechanics
Welding
Architecture
Criminal Justice
Child Development
Education
Leadership
`.trim().split('\n');

// ---------- Related topics (used by matching in requests.js) ----------
// Lets a swap match when the topics aren't named the same but one is part of the other,
// and suggests related topics when someone adds one ("Quadratics" -> Factoring, Graphing).
// No AI: we wrote these by hand. To fix a wrong link, edit or delete the line.
//
//   "Big topic: part, part"   = the big topic includes those parts.
//       Knows the big topic, needs a part   -> full match ("Quadratics covers Factoring").
//       Knows a part, needs the big topic   -> weaker match, labeled "Related topic"
//                                              ("Factoring is part of Quadratics"), shown after exact ones.
//       Parts of parts count for the full match: Algebra II -> Quadratics -> Factoring.
//   Suggestions for a part come from the FIRST line it's in, so put specific topics
//   (Quadratics, Cells) before big courses (Algebra I, Biology).
//   "Same = Other"            = the same topics ("Honors Geometry = Geometry"); levels tell them apart.
//   A name with a colon is fine ("AP Physics C: Mechanics: Kinematics"): the LAST colon starts the parts.
// Use names exactly as they appear in TOPIC_LINES above (a test checks this).
export const RELATED_LINES = `
Quadratics: Factoring, Graphing, Quadratic Formula, Completing the Square, Radicals
Pre-Algebra: Fractions, Decimals, Percentages, Ratios and Proportions, Integers, Order of Operations, Exponents
Algebra I: Linear Equations, Systems of Equations, Inequalities, Slope, Functions, Graphing, Exponents, Factoring, Polynomials, Quadratics
Algebra II: Quadratics, Polynomials, Factoring, Rational Expressions, Radicals, Complex Numbers, Exponents, Logarithms, Functions, Matrices, Sequences and Series
Geometry: Proofs, Triangles, Circles, Area and Volume, Pythagorean Theorem
Trigonometry: Unit Circle, Triangles, Pythagorean Theorem
Precalculus: Trigonometry, Functions, Polynomials, Exponents, Logarithms, Complex Numbers, Vectors, Matrices, Sequences and Series, Limits
Calculus I: Limits, Derivatives, Related Rates, Integrals
Calculus II: Integrals, Sequences and Series
AP Calculus AB: Limits, Derivatives, Related Rates, Integrals
AP Calculus BC: Limits, Derivatives, Related Rates, Integrals, Sequences and Series
Statistics: Probability
Integrated Math I: Linear Equations, Systems of Equations, Inequalities, Functions, Graphing, Slope
Integrated Math II: Quadratics, Polynomials, Triangles, Circles, Probability
Integrated Math III: Polynomials, Logarithms, Trigonometry, Statistics
Honors Algebra II = Algebra II
College Algebra = Algebra II
Honors Geometry = Geometry
Honors Precalculus = Precalculus
AP Precalculus = Precalculus
AP Statistics = Statistics
Cells: Mitosis, Meiosis, Cellular Respiration, Photosynthesis
Genetics: DNA and RNA, Punnett Squares, Meiosis, Protein Synthesis
Biology: Cells, Mitosis, Meiosis, Photosynthesis, Cellular Respiration, DNA and RNA, Protein Synthesis, Genetics, Evolution, Ecology
Life Science: Cells, Genetics, Evolution, Ecology
Stoichiometry: Moles, Chemical Reactions
Chemistry: The Periodic Table, Moles, Stoichiometry, Chemical Bonding, Chemical Reactions, Acids and Bases, Gas Laws, Thermodynamics
Electricity and Magnetism: Circuits
Physics: Kinematics, Newton's Laws, Forces and Motion, Energy, Momentum, Waves, Electricity and Magnetism, Circuits, Optics, Thermodynamics
AP Physics 1: Kinematics, Newton's Laws, Forces and Motion, Energy, Momentum
AP Physics 2: Thermodynamics, Electricity and Magnetism, Circuits, Optics, Waves
AP Physics C: Mechanics: Kinematics, Newton's Laws, Forces and Motion, Energy, Momentum
AP Physics C: E&M: Electricity and Magnetism, Circuits
Physical Science: Forces and Motion, Energy, Waves, The Periodic Table, Chemical Reactions
Environmental Science: Ecology, Energy
Essay Writing: Argumentative Essays, Rhetorical Analysis, Research Papers
Literature: Poetry, Shakespeare
Writing: Essay Writing, Grammar, Creative Writing, Research Papers
AP English Language: Rhetorical Analysis, Argumentative Essays, Essay Writing, Grammar, Vocabulary
AP English Literature: Literature, Poetry, Shakespeare, Essay Writing
World War II: The Holocaust
US History: The American Revolution, The Constitution, The Civil War, World War I, World War II, The Cold War
World History: Ancient History, The Renaissance, The Industrial Revolution, World War I, World War II, The Holocaust, The Cold War
European History: The Renaissance, The Industrial Revolution, World War I, World War II, The Holocaust, The Cold War
Government: The Constitution, Civics
Computer Science: Programming, Data Structures, Algorithms
AP Computer Science A: Java, Programming, Data Structures, Algorithms
AP Computer Science Principles: Programming
Web Development: HTML and CSS, JavaScript
Honors Biology = Biology
AP Biology = Biology
IB Biology = Biology
Honors Chemistry = Chemistry
AP Chemistry = Chemistry
IB Chemistry = Chemistry
Honors Physics = Physics
IB Physics = Physics
AP Environmental Science = Environmental Science
AP US History = US History
AP World History = World History
AP European History = European History
AP Government = Government
AP Psychology = Psychology
`.trim().split('\n');

// Short forms that stay in capitals when we tidy a topic ("ap calc bc" -> "AP ...").
// Roman numerals are here too, so "algebra ii" -> "Algebra II".
export const UPPER = new Set(('ap ib us usa uk eu sat act psat nmsqt staar tsi mcat lsat gre gmat ged ' +
  'cs ai ml dna rna atp ela esl ell esol asl pe rotc jrotc stem steam html css sql php api ui ux oop dsa ' +
  'wwi wwii ww1 ww2 nato un gdp ab bc csa csp aa aphg apush apes apwh cad cpr ' +
  'i ii iii iv v vi vii viii ix x 2d 3d').split(' '));

// Words with unusual capitals
export const SPECIAL = { ph: 'pH', ios: 'iOS', javascript: 'JavaScript', typescript: 'TypeScript',
  github: 'GitHub', matlab: 'MATLAB', latex: 'LaTeX', mcdonalds: 'McDonald’s', iphone: 'iPhone', youtube: 'YouTube' };

// Small words that stay lowercase in the middle of a topic ("Acids and Bases")
export const SMALL = new Set('a an and as at but by for in into of on or the to vs via with'.split(' '));

// Things people type that aren't a topic
export const NOT_TOPICS = new Set(('idk idc none nothing na n a nah no yes yeah ok okay hi hey hello lol lmao ' +
  'test testing tbd stuff things thing everything anything all any whatever something ' +
  'help school homework hw class classes subject subjects topic topics idek').split(' '));

// Blocked words (whole words only, so "class", "Dickens" or "Sussex" are fine).
// Kept short on purpose. Anything that slips through can still be reported.
export const BLOCKED = new Set(('fuck fucking fucker fucked fck fuk motherfucker shit shitty bullshit bitch bitches ' +
  'cunt cunts shits asshole ass dumbass jackass bastard slut whore hoe skank twat wanker prick douche ' +
  'nigger nigga niggas fag fags faggot retard retarded tranny chink spic kike gook ' +
  'porn porno nude nudes boobs tits horny cum dildo hentai onlyfans kys kms').split(' '));
// Blocked anywhere inside a word ("fuckingmath"). Only parts that never show up in real words
export const BLOCKED_PARTS = ['fuck', 'nigg', 'faggot', 'whore'];
