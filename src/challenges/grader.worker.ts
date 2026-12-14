import { evaluateJob, type Job } from './job'

self.onmessage = ({ data }: MessageEvent<Job>) => self.postMessage(evaluateJob(data))
