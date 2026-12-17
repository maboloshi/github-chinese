'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Ajv = require('ajv');
const yaml = require('js-yaml');

const ISSUE_TEMPLATE_DIR = path.join(__dirname, '..', '.github', 'ISSUE_TEMPLATE');
const YAML_FILES = fs
    .readdirSync(ISSUE_TEMPLATE_DIR)
    .filter(fileName => /\.ya?ml$/i.test(fileName))
    .sort();
const ajv = new Ajv({ allErrors: true });

async function loadValidator(schemaUrl) {
    const response = await fetch(schemaUrl);
    assert.ok(response.ok, `Failed to fetch schema ${schemaUrl}: ${response.status} ${response.statusText}`);
    return ajv.compile(await response.json());
}

let validatorsPromise;

function loadValidators() {
    validatorsPromise ??= Promise.all([
        loadValidator('https://www.schemastore.org/github-issue-forms.json'),
        loadValidator('https://www.schemastore.org/github-issue-config.json'),
    ]);
    return validatorsPromise;
}

assert.ok(YAML_FILES.length > 0, 'issue template directory should contain YAML files');

for (const fileName of YAML_FILES) {
    test(`议题模板 YAML 有效：${fileName}`, async () => {
        const filePath = path.join(ISSUE_TEMPLATE_DIR, fileName);
        const document = yaml.load(fs.readFileSync(filePath, 'utf8'), { filename: filePath });
        const [validateIssueForm, validateIssueConfig] = await loadValidators();

        if (fileName.toLowerCase() === 'config.yml' || fileName.toLowerCase() === 'config.yaml') {
            assert.ok(validateIssueConfig(document), `${fileName}: ${ajv.errorsText(validateIssueConfig.errors)}`);
            return;
        }

        const expectedOptions = new Map([
            [
                'document-issue-提交-简体中文-.yml',
                {
                    translation: '议题模板“请求翻译”',
                    bug: '议题模板“Bug 提交”',
                    feature: '议题模板“功能请求”',
                    document: '议题模板“文档问题”',
                },
            ],
            [
                'document-issue-提交-繁體中文-.yml',
                {
                    translation: '議題模板「請求翻譯」',
                    bug: '議題模板「Bug 提交」',
                    feature: '議題模板「功能請求」',
                    document: '議題模板「文檔問題」',
                },
            ],
        ]).get(fileName);
        if (expectedOptions) {
            const options = document.body.find(item => item.id === 'document')?.attributes?.options ?? [];
            const translationIndex = options.indexOf(expectedOptions.translation);
            const featureIndex = options.indexOf(expectedOptions.feature);
            const documentIndex = options.indexOf(expectedOptions.document);

            assert.ok(translationIndex >= 0, `${fileName}: missing ${expectedOptions.translation}`);
            assert.ok(
                options.indexOf(expectedOptions.bug) < translationIndex &&
                    translationIndex < featureIndex &&
                    featureIndex < documentIndex,
                `${fileName}: expected Bug, Translation, Feature, Document order`,
            );
        }

        assert.ok(
            validateIssueForm(document),
            `${fileName}: ${ajv.errorsText(validateIssueForm.errors, { separator: '\n' })}`,
        );
    });
}
