import { supabase } from '../../lib/supabase'
import { downloadTextFile, mq5FileName } from '../../lib/download'

/** Loads the robot's code from the database and saves it as a .mq5 file. */
export async function downloadRobot(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('robots').select('title, file_name, mq5_code').eq('id', id).single()
  if (error) return error.message
  if (!data?.mq5_code) return 'This robot has no code yet.'
  downloadTextFile(data.mq5_code, mq5FileName(data.file_name, data.title))
  return null
}

/** Deletes the robot's screenshot files from storage, then the robot (chat + screenshot rows go with it). */
export async function deleteRobot(id: string): Promise<string | null> {
  const { data: shots } = await supabase.from('screenshots').select('storage_path').eq('robot_id', id)
  const paths = (shots ?? []).map((s) => s.storage_path as string)
  if (paths.length) await supabase.storage.from('screenshots').remove(paths)
  const { error } = await supabase.from('robots').delete().eq('id', id)
  return error ? error.message : null
}

export async function renameRobot(id: string, title: string): Promise<string | null> {
  const clean = title.trim().slice(0, 120)
  if (!clean) return 'Name cannot be empty.'
  const { error } = await supabase.from('robots').update({ title: clean }).eq('id', id)
  return error ? error.message : null
}
