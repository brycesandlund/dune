import { Trail, type Task } from './trail.ts'

const trail = new Trail()
self.onmessage = ({ data }: MessageEvent<Task>) => {
  const changes = trail.update(data)
  const transfer = changes.flatMap(({ data }) =>
    data ? Object.values(data).map((array) => array.buffer) : [],
  )
  self.postMessage(changes, { transfer })
}
