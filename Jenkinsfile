@Library('aziron-shared-library') _

pipeline {
    agent { label 'built-in' }
    
    triggers {
        GenericTrigger(
            genericVariables: [
                [key: 'ref',                    value: '$.ref'],
                [key: 'pusher_name',            value: '$.pusher.name'],
                [key: 'comment_body',           value: '$.comment.body'],
                [key: 'pr_number',              value: '$.issue.number'],
                [key: 'pull_request_number',    value: '$.pull_request.number'],
                [key: 'target_branch',          value: '$.pull_request.base.ref'],
                [key: 'commenter',              value: '$.sender.login'],
                [key: 'requestBody',            value: '$']
            ],
            regexpFilterText: '$ref',
            regexpFilterExpression: '^refs/heads/(develop|rc/v0\\.1)$',
            token: 'aziron-ui-build'
        )
    }
    
    parameters {
        string(
            name: 'BRANCH_NAME', 
            defaultValue: '', 
            description: 'Branch to build (leave empty for webhook trigger)'
        )
        string(
            name: 'ENVIRONMENT', 
            defaultValue: 'stg', 
            trim: true, 
            description: 'Target environment (dev, qa, stg)'
        )
    }
    
    stages {
        stage('Run') {
            steps {
                script {
                    // Load configuration
                    def config = azironUi()
                    
                    // Execute UI pipeline
                    pipelineUI(config)
                }
            }
        }
    }
}
