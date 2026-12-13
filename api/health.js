import { handleHealth } from './_proxy.js'

export default function handler(req, res) {
  return handleHealth(req, res)
}
