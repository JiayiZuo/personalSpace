package workspace

import (
	"context"
	"io"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

// S3Storage is an optional attachment backend. The bucket must be private.
type S3Storage struct {
	Client *s3.Client
	Bucket string
}

func NewS3Storage(endpoint, region, bucket, accessKey, secretKey string) *S3Storage {
	cfg := aws.Config{
		Region: region,
		Credentials: aws.NewCredentialsCache(aws.CredentialsProviderFunc(func(context.Context) (aws.Credentials, error) {
			return aws.Credentials{AccessKeyID: accessKey, SecretAccessKey: secretKey, Source: "PersonalSpace"}, nil
		})),
	}
	client := s3.NewFromConfig(cfg, func(options *s3.Options) {
		if endpoint != "" {
			options.BaseEndpoint = aws.String(endpoint)
			options.UsePathStyle = true
		}
	})
	return &S3Storage{Client: client, Bucket: bucket}
}

func (s *S3Storage) put(ctx context.Context, id, mediaType string, body io.Reader, size int64) error {
	_, err := s.Client.PutObject(ctx, &s3.PutObjectInput{
		Bucket: aws.String(s.Bucket), Key: aws.String("attachments/" + id), Body: body,
		ContentType: aws.String(mediaType), ContentLength: aws.Int64(size),
	})
	return err
}

func (s *S3Storage) open(ctx context.Context, id string) (io.ReadCloser, error) {
	object, err := s.Client.GetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(s.Bucket), Key: aws.String("attachments/" + id)})
	if err != nil {
		return nil, err
	}
	return object.Body, nil
}

func (s *S3Storage) remove(ctx context.Context, id string) error {
	_, err := s.Client.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: aws.String(s.Bucket), Key: aws.String("attachments/" + id)})
	return err
}
