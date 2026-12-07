import bcrypt from 'bcryptjs';
import { User, Subject, Resource, Rating } from './models.js';
import { storeFile, removeFile } from './files.js';

export const demoPassword = 'ExamPrep123!';
export const demoUsers = [
  { name: 'Muhammad Irfan', email: 'admin@examprep.test', role: 'Admin' },
  { name: 'Ehtesham Haider', email: 'contributor@examprep.test', role: 'Contributor' },
  { name: 'Shakiba Arshad', email: 'viewer@examprep.test', role: 'Viewer' },
];

export function samplePdf() {
  const content = 'BT /F1 24 Tf 60 740 Td (ExamPrep - Software Requirements) Tj 0 -50 Td /F1 13 Tf (Functional requirements describe what the system does.) Tj 0 -25 Td (Non-functional requirements describe quality and constraints.) Tj 0 -40 Td (Practice: write three testable requirements for a library.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const start = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(pdf);
}

export async function seedDemo() {
  await Promise.all([User.init(), Subject.init(), Resource.init(), Rating.init()]);
  const passwordHash = await bcrypt.hash(demoPassword, 12);
  const users = [];
  for (const data of demoUsers) {
    // Existing demo users are preserved, including passwords and role changes.
    users.push(await User.findOneAndUpdate({ email: data.email }, { $setOnInsert: { ...data, passwordHash } }, { upsert: true, new: true, runValidators: true }));
  }
  for (const code of ['CS325L', 'SE321L', 'SE343L', 'SE323L']) {
    const subject = await Subject.findOne({ code });
    if (!subject) continue;
    if (await Resource.exists({ subject: subject._id })) {
      throw new Error(`Cannot remove lab subject ${code}: resources still use it.`);
    }
    await Subject.deleteOne({ _id: subject._id });
  }
  const definitions = [
    { code: 'SE-210', name: 'Software Requirement Engineering', clos: [
      { code: 'CLO-1', description: 'Identify and classify software requirements.' },
      { code: 'CLO-2', description: 'Apply elicitation and requirements modelling techniques.' },
    ] },
    { code: 'CS-220', name: 'Data Structures', clos: [
      { code: 'CLO-1', description: 'Explain linear data structures and their operations.' },
      { code: 'CLO-2', description: 'Analyze trees, graphs, and algorithm complexity.' },
    ] },
    { code: 'CS-230', name: 'Computer Networks', clos: [
      { code: 'CLO-1', description: 'Explain layered network models and protocols.' },
      { code: 'CLO-2', description: 'Apply addressing and routing concepts.' },
    ] },
    { code: 'CS325', name: 'Operating Systems', clos: [
      { code: 'CLO-1', description: 'C2 (Understand): Describe operating-system structures and explain their core functions.' },
      { code: 'CLO-2', description: 'C4 (Analyze): Analyze core operating-system algorithms and compare their performance.' },
      { code: 'CLO-3', description: 'C3 (Apply): Use system software and tools available in modern operating systems.' },
    ] },
    { code: 'CS332', name: 'Design and Analysis of Algorithms', clos: [
      { code: 'CLO-1', description: 'C2 (Understand): Explain the best, expected, and worst-case behavior of an algorithm.' },
      { code: 'CLO-2', description: 'C1 (Remember): Identify data characteristics, conditions, and assumptions that affect algorithm behavior.' },
      { code: 'CLO-3', description: 'C3 (Apply): Compute the time and space complexity of simple algorithms.' },
      { code: 'CLO-4', description: 'C2 (Understand): Differentiate standard complexity classes.' },
      { code: 'CLO-5', description: 'C3 (Apply): Use Big O, Omega, and Theta notation to express asymptotic bounds on algorithm time and space complexity.' },
    ] },
    { code: 'SE321', name: 'Software Construction and Development', clos: [
      { code: 'CLO-1', description: 'C1 (Remember): Define software construction concepts, coding standards, and development tools.' },
      { code: 'CLO-2', description: 'C2 (Understand): Explain how construction practices support maintainable software components.' },
      { code: 'CLO-3', description: 'C3 (Apply): Implement software components that meet stated requirements and coding conventions.' },
      { code: 'CLO-4', description: 'C4 (Analyze): Inspect and debug code to identify defects and compare implementation alternatives.' },
    ] },
    { code: 'SE343', name: 'Software Quality Engineering', clos: [
      { code: 'CLO-1', description: 'C1 (Remember): List software quality attributes, assurance activities, and testing levels.' },
      { code: 'CLO-2', description: 'C2 (Understand): Differentiate quality assurance, quality control, verification, and validation.' },
      { code: 'CLO-3', description: 'C3 (Apply): Apply testing techniques and compute basic quality measures for a software product.' },
      { code: 'CLO-4', description: 'C4 (Analyze): Analyze test results and inspect software risks to identify quality concerns.' },
    ] },
    { code: 'SE323', name: 'Mobile Application Development', clos: [
      { code: 'CLO-1', description: 'C1 (Remember): Identify mobile platforms, development environments, and common application components.' },
      { code: 'CLO-2', description: 'C2 (Understand): Explain mobile application lifecycle, user-interface, storage, and network concepts.' },
      { code: 'CLO-3', description: 'C3 (Apply): Implement mobile application features using a suitable development framework.' },
      { code: 'CLO-4', description: 'C4 (Analyze): Debug mobile applications and compare their behavior across test conditions.' },
    ] },
    { code: 'EL271', name: 'Expository Writing', clos: [
      { code: 'CLO-1', description: 'C1 (Remember): Identify the parts and conventions of an expository text.' },
      { code: 'CLO-2', description: 'C2 (Understand): Summarize source material and explain how evidence supports a central claim.' },
      { code: 'CLO-3', description: 'C3 (Apply): Construct a clear, organized expository essay using relevant evidence and appropriate citations.' },
      { code: 'CLO-4', description: 'C4 (Analyze): Analyze sources and differentiate supported claims from unsupported statements.' },
    ] },
  ];
  const refreshDraftCloDescriptions = new Set(['CS325', 'CS332']);
  const subjects = [];
  for (const data of definitions) {
    const subject = await Subject.findOneAndUpdate({ code: data.code }, { $setOnInsert: data }, { new: true, upsert: true, runValidators: true });
    // Add newly defined CLOs to existing subjects without replacing local edits or other CLOs.
    let addedClo = false;
    for (const clo of data.clos) {
      const existing = subject.clos.find(row => row.code.toUpperCase() === clo.code.toUpperCase());
      if (!existing) {
        subject.clos.push(clo);
        addedClo = true;
      } else if (refreshDraftCloDescriptions.has(data.code) && existing.description !== clo.description) {
        existing.description = clo.description;
        addedClo = true;
      }
    }
    if (addedClo) await subject.save();
    subjects.push(subject);
  }
  const samples = [
    { seedKey: 'requirements-guide', title: 'Functional vs non-functional requirements', description: 'A concise revision sheet with examples and a practice question. Start here for your SE-210 revision.', subject: 0, clo: 0, status: 'approved', file: 'requirements-guide.pdf', mime: 'application/pdf', buffer: samplePdf() },
    { seedKey: 'elicitation-checklist', title: 'Requirements elicitation checklist', description: 'Prepare for interviews, focus groups, and questionnaires. Includes a short stakeholder checklist.', subject: 0, clo: 1, status: 'approved', file: 'elicitation-checklist.txt', mime: 'text/plain', buffer: Buffer.from('REQUIREMENTS ELICITATION CHECKLIST\n\n1. Identify stakeholders and their goals.\n2. Prepare open-ended interview questions.\n3. Record assumptions and constraints.\n4. Classify functional and non-functional requirements.\n5. Validate findings with stakeholders.\n6. Write measurable acceptance criteria.\n') },
    { seedKey: 'linear-structures', title: 'Stacks and queues: quick revision', description: 'LIFO vs FIFO, common operations, and time complexity in a readable study note.', subject: 1, clo: 0, status: 'approved', file: 'stacks-and-queues.txt', mime: 'text/plain', buffer: Buffer.from('STACKS AND QUEUES\n\nStack: Last In, First Out (LIFO).\nOperations: push, pop, peek. Typical complexity: O(1).\nExamples: undo history and call stacks.\n\nQueue: First In, First Out (FIFO).\nOperations: enqueue, dequeue, front. Typical complexity: O(1).\nExamples: task scheduling and breadth-first search.\n') },
    { seedKey: 'network-layers', title: 'The OSI model at a glance', description: 'Seven network layers, from physical transmission to application services.', subject: 2, clo: 0, status: 'approved', file: 'osi-model.txt', mime: 'text/plain', buffer: Buffer.from('THE OSI MODEL\n\n7 Application - network services for applications\n6 Presentation - encoding and representation\n5 Session - communication sessions\n4 Transport - end-to-end delivery\n3 Network - addressing and routing\n2 Data Link - frames and local delivery\n1 Physical - transmission of bits\n') },
    { seedKey: 'pending-trees', title: 'Binary search trees practice questions', description: 'A new contribution awaiting faculty review. Log in as Admin to preview and approve or reject it.', subject: 1, clo: 1, status: 'pending', file: 'tree-practice.txt', mime: 'text/plain', buffer: Buffer.from('BINARY SEARCH TREES - PRACTICE\n\n1. Insert 8, 3, 10, 1, 6 into a BST.\n2. Write the inorder traversal.\n3. Compare balanced and skewed tree search complexity.\n') },
    { seedKey: 'rejected-routing', title: 'Routing notes — draft', description: 'An example of a rejected submission, visible in the contributor history and admin archive.', subject: 2, clo: 1, status: 'rejected', file: 'routing-draft.txt', mime: 'text/plain', buffer: Buffer.from('Routing draft. This example needs further detail and verification.\n') },
  ];
  let created = 0;
  for (const sample of samples) {
    if (await Resource.exists({ seedKey: sample.seedKey })) continue;
    const subject = subjects[sample.subject];
    const clo = subject.clos[sample.clo];
    if (!clo) throw new Error(`Demo subject ${subject.code} is missing a CLO. Existing subject data was preserved.`);
    const stored = await storeFile({ originalname: sample.file, mimetype: sample.mime, size: sample.buffer.length, buffer: sample.buffer });
    let resource;
    try {
      resource = await Resource.create({ seedKey: sample.seedKey, title: sample.title, description: sample.description, subject: subject._id, clo: clo._id, uploader: users[1]._id, status: sample.status, ...stored,
        ...(sample.status !== 'pending' ? { reviewedBy: users[0]._id, reviewedAt: new Date() } : {}),
        rejectionReason: sample.status === 'rejected' ? 'Please add complete routing examples and verify the terminology.' : '',
      });
    } catch (error) { await removeFile(stored.storageName); throw error; }
    if (sample.status === 'approved') await Rating.create({ resource: resource._id, user: users[2]._id, stars: sample.subject === 0 ? 5 : 4 });
    created++;
  }
  return { users, subjects, created };
}
