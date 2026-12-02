// @vitest-environment jsdom
// Export Théia avec propositions indispensables / inacceptables (déclarations
// REQUIRED_RESPONSES et FATAL_RESPONSES, interaction rattachée à un autre identifiant).
import { describe, it, expect } from 'vitest';
import { parsePackage, versDossiers } from '../src/lib/qti.js';

const item = (decls) => `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="MULTIPLECHOICE_QUESTION_1" title="Question 1" adaptive="false" timeDependent="false" toolName="Theia">
${decls}
<responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="identifier"><correctResponse><value>C_B</value><value>C_E</value></correctResponse></responseDeclaration>
<outcomeDeclaration identifier="SCORE" cardinality="single" baseType="integer"/>
<itemBody><choiceInteraction responseIdentifier="MULTIPLECHOICE_QUESTION_1" maxChoices="5"><prompt><p>Énoncé</p></prompt>
<simpleChoice identifier="C_A">A</simpleChoice><simpleChoice identifier="C_B">B</simpleChoice><simpleChoice identifier="C_C">C</simpleChoice><simpleChoice identifier="C_D">D</simpleChoice><simpleChoice identifier="C_E">E</simpleChoice>
</choiceInteraction></itemBody></assessmentItem>`;

describe('indispensables et inacceptables Théia', () => {
  it('garde les bonnes réponses et lit les deux listes', async () => {
    const xml = item(`<responseDeclaration identifier="REQUIRED_RESPONSES" cardinality="single"><correctResponse><value>C_B</value></correctResponse></responseDeclaration>
<responseDeclaration identifier="FATAL_RESPONSES" cardinality="multiple"><correctResponse><value>C_D</value></correctResponse></responseDeclaration>`);
    const res = await parsePackage({ 'q.xml': xml });
    const [d] = versDossiers(res.questions);
    const c = d.questions[0].correction;
    expect(c.bonnes).toEqual(['C_B', 'C_E']);
    expect(c.indispensables).toEqual(['C_B']);
    expect(c.inacceptables).toEqual(['C_D']);
  });

  it('sans ces déclarations, les listes sont vides', async () => {
    const res = await parsePackage({ 'q.xml': item('') });
    const c = versDossiers(res.questions)[0].questions[0].correction;
    expect(c.bonnes).toEqual(['C_B', 'C_E']);
    expect(c.indispensables).toEqual([]);
    expect(c.inacceptables).toEqual([]);
  });
});
