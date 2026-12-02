// Run with:  node supabase/functions/ai-builder/lib.test.ts
import assert from 'node:assert/strict'
import { extractFileName, extractMq5, joinContinuation, titleFromFileName, visibleChatText, CODE_HIDDEN_NOTE } from './lib.ts'

const reply = 'Suggested file name: EMA_Cross_RSI.mq5\n\n```mql5\n#property copyright "MK"\nint OnInit(){return 0;}\nvoid OnTick(){}\n```\n\nTest on demo first.'
assert.equal(extractFileName(reply), 'EMA_Cross_RSI.mq5')
assert.equal(extractFileName('Suggested file name: **My_Bot.mq5**'), 'My_Bot.mq5')
assert.equal(extractMq5(reply), '#property copyright "MK"\nint OnInit(){return 0;}\nvoid OnTick(){}\n')
assert.equal(extractMq5('Just a question?'), null)
assert.equal(extractMq5('```\nnot code\n```'), null)
assert.equal(extractMq5('```mql5\n#include <Trade\\Trade.mqh>\nvoid OnTick(){'), '#include <Trade\\Trade.mqh>\nvoid OnTick(){\n') // unclosed
assert.equal(titleFromFileName('EMA_Cross_RSI.mq5'), 'EMA Cross RSI')

// chat mode hides code
assert.equal(visibleChatText('Hello'), 'Hello')
assert.equal(visibleChatText('Hi ``'), 'Hi ')
assert.equal(visibleChatText('Hi ```mql5\nvoid'), 'Hi ' + CODE_HIDDEN_NOTE)
assert.equal(visibleChatText('A ```x``` B'), 'A ' + CODE_HIDDEN_NOTE + ' B')

// continuation joining
const partial = 'Intro\n```mql5\nint a = 1;\nint b = 2;\nvoid OnT'
assert.equal(joinContinuation(partial, 'ick(){}\n```'), partial + 'ick(){}\n```')
assert.equal(joinContinuation(partial, '```mql5\nvoid OnTick(){}\n```'), 'Intro\n```mql5\nint a = 1;\nint b = 2;\nvoid OnTick(){}\n```')
assert.equal(joinContinuation(partial, 'int b = 2;\nvoid OnTick(){}\n```'), 'Intro\n```mql5\nint a = 1;\nint b = 2;\nvoid OnTick(){}\n```')
const p2 = 'x\n```mql5\ninput double InpRisk = 1.0; // Risk\n'
assert.equal(joinContinuation(p2, 'input int InpMax = 3;\n```'), p2 + 'input int InpMax = 3;\n```')

console.log('lib tests passed')
