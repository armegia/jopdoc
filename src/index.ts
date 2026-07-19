import joplin from 'api';
import { FileSystemItem } from 'api/types';
import { spawn } from 'child_process';
import { join } from 'path';

const fs = require('fs-extra');
const os = require('os');
const path = require('path');

interface PendingNote {
	body: string;
	outFilePath: string;
	title: string;
}

function destDir(context:any) {
	return context.destPath;
}

function safeTitle(title:string) {
	return title.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, '_').replace(/\.+$/g, '') || 'Untitled';
}

function resourceExtension(resource:any, filePath:string) {
	const extension = resource.file_extension || path.extname(resource.filename || '') || path.extname(filePath);
	if (!extension) return '';
	return `.${extension.replace(/^\./, '').replace(/[^a-zA-Z0-9]/g, '')}`;
}

function resolveImages(markdown:string, resourceFiles:Map<string, string>) {
	return markdown.replace(/!\[([^\]]*)\]\(\s*<?:\/([0-9a-fA-F]{32})>?(?:\s+("[^"]*"|'[^']*'))?\s*\)/g, (match, altText, resourceId, title) => {
		const resourceFile = resourceFiles.get(resourceId);
		if (!resourceFile) {
			console.warn(`Jopdoc - Image resource ${resourceId} was not provided by Joplin`);
			return match;
		}

		const optionalTitle = title ? ` ${title}` : '';
		return `![${altText}](${resourceFile}${optionalTitle})`;
	});
}

async function convertNote(note:PendingNote, tempDir:string, resourceFiles:Map<string, string>, installDir:string) {
	const tempInputPath = join(tempDir, `${note.title}.md`);
	const markdown = resolveImages(note.body, resourceFiles);
	await fs.writeFile(tempInputPath, markdown, 'utf8');
	const luaFilterPath = join(installDir, 'mermaid-filter.lua');

	await new Promise<void>((resolve, reject) => {
		const proc = spawn('pandoc', [
			'-f', 'gfm',
			'-t', 'docx',
			'--lua-filter', luaFilterPath,
			'--resource-path', tempDir,
			'-o', note.outFilePath,
			tempInputPath,
		], {
			env: { ...process.env, JOPDOC_TMPDIR: tempDir },
		});
		let errorOutput = '';
		proc.stderr.on('data', data => errorOutput += data.toString());
		proc.on('error', reject);
		proc.on('close', code => {
			if (code === 0) {
				console.log(`Jopdoc - ${note.title} exported!`);
				resolve();
			} else {
				reject(new Error(`pandoc exited with code ${code}: ${errorOutput.trim()}`));
			}
		});
	});
}

joplin.plugins.register({
	onStart: async function() {
		console.log('Jopdoc registered...');
		const installDir = await joplin.plugins.installationDir();
		let tempDir = '';
		let pendingNotes:PendingNote[] = [];
		let resourceFiles = new Map<string, string>();

		await joplin.interop.registerExportModule({
			description: 'Word Document Export',
			format: 'docx',
			target: FileSystemItem.Directory,
			isNoteArchive: false,

			onInit: async (context:any) => {
				await fs.mkdirp(destDir(context));
				tempDir = await fs.mkdtemp(join(os.tmpdir(), 'jopdoc-'));
				pendingNotes = [];
				resourceFiles = new Map<string, string>();
			},

			onProcessItem: async (context:any, itemType:number, item:any) => {
				if (itemType === 2) { // notebooks = itemType 2
					console.log("Jopdoc - I'm a notebook!");
				} else if (itemType === 1) { // individual notes = itemType 1
					const title = safeTitle(item.title);
					const outFilePath = join(destDir(context), `${title}.docx`);
					console.info(`Jopdoc - Queuing export to: ${outFilePath}`);
					pendingNotes.push({ body: item.body, outFilePath, title });
				}
			},

			onProcessResource: async (_context:any, resource:any, filePath:string) => {
				const resourceFile = `${resource.id}${resourceExtension(resource, filePath)}`;
				await fs.copy(filePath, join(tempDir, resourceFile));
				resourceFiles.set(resource.id, resourceFile);
			},

			onClose: async (_context:any) => {
				try {
					for (const note of pendingNotes) {
						await convertNote(note, tempDir, resourceFiles, installDir);
					}
				} finally {
					await fs.remove(tempDir);
				}
			},
		});
	},
});
