import { StateGraph, START, END } from '@langchain/langgraph'
import { PipelineState } from './state'
import { config } from '../config'
import { componentDiscoveryNode } from './nodes/component-discovery'
import { guardrailNode } from './nodes/guardrail'
import { generateNode } from './nodes/generate'
import { validateNode } from './nodes/validate'
import { repairNode } from './nodes/repair'

function routeAfterGuardrail(state: typeof PipelineState.State) {
  return state.blocked ? 'blocked' : 'generate'
}

function routeAfterValidate(state: typeof PipelineState.State) {
  if (state.errors.length === 0) return 'done'
  if (state.retries >= config.maxRepairRetries) return 'done'
  return 'repair'
}

export const pipeline = new StateGraph(PipelineState)
  .addNode('component-discovery', componentDiscoveryNode)
  .addNode('guardrail', guardrailNode)
  .addNode('generate',  generateNode)
  .addNode('validate',  validateNode)
  .addNode('repair',    repairNode)
  .addEdge(START, 'component-discovery')
  .addEdge('component-discovery', 'guardrail')
  .addConditionalEdges('guardrail', routeAfterGuardrail, {
    generate: 'generate',
    blocked:  END,
  })
  .addEdge('generate', 'validate')
  .addConditionalEdges('validate', routeAfterValidate, {
    done:   END,
    repair: 'repair',
  })
  .addEdge('repair', 'validate')
  .compile()
